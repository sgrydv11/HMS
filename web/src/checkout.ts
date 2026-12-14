import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartQuote, DeliveryDetails, OrderReceipt, Store, errorMessage, formatPrice } from './store';
import { Toasts } from './toasts';

@Component({ imports: [RouterLink], templateUrl: './checkout.html' })
export class CheckoutPage {
  readonly store = inject(Store);
  private readonly toasts = inject(Toasts);
  readonly quote = signal<CartQuote | null>(null);
  readonly receipt = signal<OrderReceipt | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly price = formatPrice;
  private attempt?: { fingerprint: string; id: string };

  constructor() { if (this.store.count()) void this.loadQuote(); }

  loadQuote() {
    this.loading.set(true);
    this.error.set('');
    this.store.quote().subscribe({
      next: quote => { this.quote.set(quote); this.loading.set(false); },
      error: error => { this.error.set(errorMessage(error)); this.loading.set(false); },
    });
  }

  async submit(event: Event) {
    event.preventDefault();
    const quote = this.quote();
    if (this.busy() || !quote?.valid || !quote.subtotal) return;
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const field = (name: keyof DeliveryDetails) => String(data.get(name) ?? '').trim();
    const customer = {
      name: field('name'), phone: field('phone'), email: field('email'), address: field('address'),
      city: field('city'), state: field('state'), postalCode: field('postalCode'),
    };
    const cart = quote.lines.map(({ slug, quantity }) => ({ slug, quantity }));
    this.busy.set(true);
    this.error.set('');
    try {
      const requestId = await this.requestId(JSON.stringify({ cart: [...cart].sort((a, b) => a.slug.localeCompare(b.slug)), subtotal: quote.subtotal, customer }));
      const { order } = await this.store.placeOrder(requestId, cart, quote.subtotal, customer);
      this.receipt.set(order);
      this.store.completeCheckout(cart);
      this.toasts.show('Order request submitted.');
      try { sessionStorage.removeItem('hms-checkout-attempt'); } catch { /* Storage may be unavailable. */ }
    } catch (error) {
      const message = errorMessage(error);
      this.error.set(message);
      this.toasts.show(message, true);
    } finally { this.busy.set(false); }
  }

  private async requestId(payload: string) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
    const fingerprint = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    if (this.attempt?.fingerprint === fingerprint) return this.attempt.id;
    try {
      const saved = JSON.parse(sessionStorage.getItem('hms-checkout-attempt') ?? 'null');
      if (saved?.fingerprint === fingerprint && /^[0-9a-f-]{36}$/.test(saved.id)) return saved.id as string;
    } catch { /* Use the current page's attempt when storage is unavailable. */ }
    this.attempt = { fingerprint, id: crypto.randomUUID() };
    try { sessionStorage.setItem('hms-checkout-attempt', JSON.stringify(this.attempt)); } catch { /* The attempt remains available in memory. */ }
    return this.attempt.id;
  }
}
