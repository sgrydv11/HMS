import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Toasts } from './toasts';

export interface Category { slug: string; name: string; coverImage?: string | null }
export interface Subcategory extends Category { category: string }
export interface GalleryImage { image: string; alt: string }
export const serialStatuses = ['IN_STOCK', 'SOLD', 'RETURNED', 'DEFECTIVE'] as const;
export type SerialStatus = typeof serialStatuses[number];
export interface SerialInput { primary: string; secondary: string | null; status: SerialStatus }
export interface ProductSerial extends SerialInput { id: number }
export interface Product {
  slug: string; category: string; name: string; description: string;
  price: number; stock: number; minimum: number; active: boolean; image?: string | null;
  subcategory?: string; brand?: string | null; modelName?: string; sku?: string; serialized?: boolean;
  specs?: Record<string, string | number | boolean>; gallery?: GalleryImage[];
  originalPrice?: number;
}
export type OfferCollection = 'today' | 'week';
export interface PublicOffer { id: number; collection: OfferCollection; title: string; endsAt: string; product: Product }
export interface OfferInput { collection: OfferCollection; productSlug: string; title: string; price: number; startsAt: string; endsAt: string; active: boolean }
export interface StaffOffer extends OfferInput { id: number; productName: string }
export interface CartEntry { slug: string; quantity: number }
export interface DeliveryDetails { name: string; phone: string; email: string; address: string; city: string; state: string; postalCode: string }
export interface OrderReceipt { reference: string; subtotal: number; status: 'PENDING_REVIEW' }
export interface OrderRequest extends OrderReceipt {
  createdAt: string; customer: DeliveryDetails;
  items: { slug: string; name: string; sku?: string; quantity: number; unitPrice: number; total: number }[];
}
export interface CartQuote {
  valid: boolean;
  subtotal: number | null;
  lines: (CartEntry & { product?: Product; total: number | null; issue?: string })[];
}
export interface Staff { email: string; role: string }

export function errorMessage(error: unknown) {
  if (error instanceof HttpErrorResponse && typeof error.error?.error?.message === 'string') {
    return error.error.error.message;
  }
  return 'Could not connect to the store. Please try again.';
}

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export const formatPrice = (value: number) => currency.format(value / 100);

@Injectable({ providedIn: 'root' })
export class Store {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);
  private readonly entries = signal<CartEntry[]>(this.readCart());
  private readonly favorites = signal<string[]>(this.readWishlist());
  readonly wishlist = this.favorites.asReadonly();
  readonly cart = this.entries.asReadonly();
  readonly count = computed(() => this.entries().reduce((sum, item) => sum + item.quantity, 0));

  catalogue(query = '', category = '', subcategory = '') {
    return this.http.get<{ demo: boolean; categories: Category[]; subcategories: Subcategory[]; products: Product[] }>('/api/v1/catalogue', {
      params: { q: query, category, subcategory },
    });
  }

  product(slug: string) {
    return this.http.get<{ product: Product }>(`/api/v1/products/${encodeURIComponent(slug)}`);
  }

  offers() { return this.http.get<{ offers: PublicOffer[] }>('/api/v1/offers'); }

  quote() {
    return this.http.post<CartQuote>('/api/v1/cart/quote', this.entries());
  }

  placeOrder(requestId: string, cart: readonly CartEntry[], subtotal: number, customer: DeliveryDetails) {
    return firstValueFrom(this.http.post<{ order: OrderReceipt }>('/api/v1/checkout', { requestId, cart, subtotal, customer }));
  }

  completeCheckout(cart: readonly CartEntry[]) {
    const submitted = new Map(cart.map(item => [item.slug, item.quantity]));
    this.saveCart(this.entries().flatMap(item => {
      const quantity = item.quantity - (submitted.get(item.slug) ?? 0);
      return quantity > 0 ? [{ ...item, quantity }] : [];
    }));
  }

  add(product: Product, requested = product.minimum) {
    if (!Number.isInteger(requested) || requested < product.minimum) return this.toasts.show(`Minimum order is ${product.minimum} units.`, true);
    const previous = this.entries().find(item => item.slug === product.slug)?.quantity ?? 0;
    if (!previous && this.entries().length >= 50) return this.toasts.show('Your cart can hold up to 50 different products.', true);
    const quantity = previous + requested;
    if (quantity > product.stock || quantity > 100_000) return this.toasts.show(`Up to ${Math.min(product.stock, 100_000)} units can be added.`, true);
    this.saveQuantity(product.slug, quantity);
    this.toasts.show(`${product.name} added to cart.`);
  }

  updateCart(slug: string, quantity: number, product?: Product) {
    const name = product?.name ?? slug;
    if (quantity > 0 && product && (quantity < product.minimum || quantity > product.stock)) {
      this.toasts.show(quantity < product.minimum ? `Minimum order is ${product.minimum} units.` : `Only ${product.stock} units are available.`, true);
      return false;
    }
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100_000) return false;
    this.saveQuantity(slug, quantity);
    this.toasts.show(quantity === 0 ? `${name} removed from cart.` : `Quantity updated for ${name}.`);
    return true;
  }

  toggleWishlist(product: Product) {
    if (this.favorites().includes(product.slug)) return this.removeFromWishlist(product.slug, product.name);
    this.saveWishlist([...this.favorites(), product.slug]);
    this.toasts.show(`${product.name} added to wishlist.`);
  }

  removeFromWishlist(slug: string, name = slug) {
    this.saveWishlist(this.favorites().filter(item => item !== slug));
    this.toasts.show(`${name} removed from wishlist.`);
  }

  private saveWishlist(slugs: string[]) {
    this.favorites.set(slugs);
    try { localStorage.setItem('hms-wishlist', JSON.stringify(slugs)); } catch { /* The wishlist remains available in memory. */ }
  }

  private readWishlist(): string[] {
    try {
      const slugs: unknown = JSON.parse(localStorage.getItem('hms-wishlist') ?? '[]');
      return Array.isArray(slugs) ? [...new Set(slugs.filter((slug): slug is string => typeof slug === 'string' && slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)))] : [];
    } catch { return []; }
  }

  private saveQuantity(slug: string, quantity: number) {
    const current = this.entries().filter(item => item.slug !== slug);
    if (quantity > 0) current.push({ slug, quantity });
    this.saveCart(current);
  }

  private saveCart(current: CartEntry[]) {
    this.entries.set(current);
    try { localStorage.setItem('hms-cart', JSON.stringify(current)); } catch { /* Use in-memory cart when storage is unavailable. */ }
  }

  private readCart(): CartEntry[] {
    try {
      const entries: unknown = JSON.parse(localStorage.getItem('hms-cart') ?? '[]');
      if (!Array.isArray(entries)) return [];
      const valid = entries.filter((entry): entry is CartEntry => entry && typeof entry.slug === 'string' &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug) && entry.slug.length <= 80 &&
        Number.isInteger(entry.quantity) && entry.quantity > 0 && entry.quantity <= 100_000);
      return [...new Map(valid.map(entry => [entry.slug, entry])).values()].slice(0, 50);
    } catch { return []; }
  }
}

@Injectable({ providedIn: 'root' })
export class StaffApi {
  private readonly http = inject(HttpClient);
  session() { return firstValueFrom(this.http.get<Staff>('/api/v1/staff/session')); }
  login(email: string, password: string) { return firstValueFrom(this.http.post<Staff>('/api/v1/staff/login', { email, password })); }
  logout() { return firstValueFrom(this.http.post('/api/v1/staff/logout', {})); }
  orderRequests() { return firstValueFrom(this.http.get<{ orders: OrderRequest[] }>('/api/v1/admin/order-requests')); }
  offers() { return firstValueFrom(this.http.get<{ offers: StaffOffer[] }>('/api/v1/admin/offers')); }
  saveOffer(offer: OfferInput, id?: number) {
    return firstValueFrom(id === undefined
      ? this.http.post('/api/v1/admin/offers', offer)
      : this.http.put(`/api/v1/admin/offers/${id}`, offer));
  }
  products() { return firstValueFrom(this.http.get<{ categories: Category[]; subcategories: Subcategory[]; products: Product[] }>('/api/v1/admin/products')); }
  addCategory(category: Category) { return firstValueFrom(this.http.post('/api/v1/admin/categories', category)); }
  addSubcategory(subcategory: Subcategory) { return firstValueFrom(this.http.post('/api/v1/admin/subcategories', subcategory)); }
  serials(slug: string) { return firstValueFrom(this.http.get<{ serials: ProductSerial[] }>(this.serialPath(slug))); }
  addSerial(slug: string, serial: SerialInput) { return firstValueFrom(this.http.post(this.serialPath(slug), serial)); }
  setSerialStatus(slug: string, id: number, status: SerialStatus) {
    return firstValueFrom(this.http.patch(`${this.serialPath(slug)}/${id}`, { status }));
  }
  private serialPath(slug: string) { return `/api/v1/admin/products/${encodeURIComponent(slug)}/serials`; }
  save(product: Product, original: string | null) {
    return firstValueFrom(original
      ? this.http.put(`/api/v1/admin/products/${encodeURIComponent(original)}`, product)
      : this.http.post('/api/v1/admin/products', product));
  }
}
