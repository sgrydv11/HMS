import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { OfferCollection, OfferInput, Product, StaffApi, StaffOffer, errorMessage, formatPrice } from './store';

function localInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function defaultSchedule(collection: OfferCollection) {
  const now = new Date();
  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + (collection === 'today' ? 1 : 7));
  return { startsAt: localInput(now.toISOString()), endsAt: localInput(end.toISOString()) };
}

@Component({ selector: 'hms-offers-admin', imports: [DatePipe], templateUrl: './offers-admin.html' })
export class OffersAdmin {
  readonly products = input.required<Product[]>();
  private readonly api = inject(StaffApi);
  readonly offers = signal<StaffOffer[]>([]);
  readonly editor = signal<(OfferInput & { id?: number }) | null>(null);
  readonly selectedProduct = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly price = formatPrice;

  constructor() { void this.run(() => this.refresh()); }

  edit(offer?: StaffOffer) {
    this.message.set('');
    this.error.set('');
    this.selectedProduct.set(offer?.productSlug ?? '');
    this.editor.set(offer ? { ...offer, startsAt: localInput(offer.startsAt), endsAt: localInput(offer.endsAt) }
      : { collection: 'today', productSlug: '', title: '', price: 0, active: false, ...defaultSchedule('today') });
  }

  changeCollection(value: string) {
    const collection = value as OfferCollection;
    this.editor.update(offer => offer && { ...offer, collection, ...(offer.id === undefined ? defaultSchedule(collection) : {}) });
  }

  async save(event: Event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget as HTMLFormElement);
    const [rupees, paise = ''] = String(fields.get('price')).split('.');
    const starts = new Date(String(fields.get('startsAt')));
    const ends = new Date(String(fields.get('endsAt')));
    if (!Number.isFinite(starts.getTime()) || !Number.isFinite(ends.getTime()) || ends <= starts) {
      this.error.set('Enter a start time and a later end time.');
      return;
    }
    const input: OfferInput = {
      collection: String(fields.get('collection')) as OfferCollection, title: String(fields.get('title')),
      productSlug: String(fields.get('productSlug')), price: Number(rupees) * 100 + Number(paise.padEnd(2, '0')),
      startsAt: starts.toISOString(), endsAt: ends.toISOString(), active: fields.has('active'),
    };
    await this.run(async () => {
      await this.api.saveOffer(input, this.editor()?.id);
      this.editor.set(null);
      this.message.set('Offer saved.');
      await this.refresh();
    });
  }

  status(offer: StaffOffer) {
    if (!offer.active) return 'Draft';
    const now = Date.now();
    if (Date.parse(offer.endsAt) <= now) return 'Expired';
    if (Date.parse(offer.startsAt) > now) return 'Scheduled';
    const product = this.products().find(item => item.slug === offer.productSlug);
    if (!product?.active || product.stock < product.minimum || product.price <= offer.price) return 'Product unavailable for offer';
    return 'Published';
  }

  private async refresh() { this.offers.set((await this.api.offers()).offers); }

  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try { await action(); }
    catch (error) { this.error.set(errorMessage(error)); }
    finally { this.busy.set(false); }
  }
}
