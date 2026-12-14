import { AfterViewInit, Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, map, of, startWith, Subject, switchMap } from 'rxjs';
import { CartQuote, Category, GalleryImage, Product, PublicOffer, Store, Subcategory, errorMessage, formatPrice } from './store';
import { Toasts } from './toasts';
import { ProductCarousel } from './product-carousel';
import Swiper from 'swiper';
import { A11y, Navigation, Pagination } from 'swiper/modules';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './store-layout.html',
})
export class StoreLayout {
  readonly store = inject(Store);
  readonly categories = signal<Category[]>([]);
  readonly menuOpen = signal(false);
  readonly searchOpen = signal(false);
  readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  private readonly router = inject(Router);
  constructor() {
    this.store.catalogue().pipe(takeUntilDestroyed()).subscribe({ next: result => this.categories.set(result.categories), error: () => this.categories.set([]) });
  }
  search(event: Event, query: string) {
    event.preventDefault();
    this.searchOpen.set(false);
    void this.router.navigate(['/shop'], { queryParams: query.trim() ? { q: query.trim() } : {} });
  }
  toggleSearch() {
    this.searchOpen.update(open => !open);
    this.menuOpen.set(false);
    if (this.searchOpen()) requestAnimationFrame(() => this.searchInput()?.nativeElement.focus());
  }
  toggleMenu() {
    this.menuOpen.update(open => !open);
    this.searchOpen.set(false);
  }
}

@Component({ selector: 'hms-catalogue', imports: [RouterLink, NgTemplateOutlet, ProductCarousel], templateUrl: './catalogue.html' })
export class CataloguePage implements AfterViewInit {
  private readonly route = inject(ActivatedRoute);
  readonly store = inject(Store);
  readonly home = Boolean(this.route.snapshot.data['home']);
  readonly state = signal<{ categories: Category[]; subcategories: Subcategory[]; products: Product[]; demo?: boolean; loading?: boolean; error?: string }>({ categories: [], subcategories: [], products: [], loading: true });
  readonly query = signal('');
  readonly category = signal('');
  readonly categoryTitle = computed(() => this.state().categories.find(item => item.slug === this.category())?.name ?? 'All products');
  readonly subcategory = signal('');
  readonly visibleSubcategories = computed(() => this.state().subcategories.filter(item => item.category === this.category()));
  readonly subcategoryTitle = computed(() => this.visibleSubcategories().find(item => item.slug === this.subcategory())?.name);
  readonly filtersOpen = signal(false);
  readonly sort = signal('featured');
  readonly inStockOnly = signal(false);
  readonly page = signal(1);
  private readonly pageSize = 24;
  readonly featuredProducts = computed(() => this.state().products.filter(product => product.image && product.stock >= product.minimum).slice(0, 6));
  readonly offers = signal<PublicOffer[]>([]);
  readonly todayOffers = computed(() => this.offers().filter(offer => offer.collection === 'today').map(offer => ({ ...offer.product, offerTitle: offer.title })));
  readonly weekOffers = computed(() => this.offers().filter(offer => offer.collection === 'week').map(offer => ({ ...offer.product, offerTitle: offer.title })));
  readonly visibleProducts = computed(() => {
    const products = this.state().products.filter(product => !this.inStockOnly() || product.stock >= product.minimum);
    if (this.sort() === 'low') products.sort((a, b) => a.price - b.price);
    if (this.sort() === 'high') products.sort((a, b) => b.price - a.price);
    if (this.sort() === 'name') products.sort((a, b) => a.name.localeCompare(b.name));
    return products;
  });
  readonly pageCount = computed(() => Math.ceil(this.visibleProducts().length / this.pageSize));
  readonly displayedProducts = computed(() => {
    if (this.home) return this.visibleProducts().slice(0, 12);
    const start = (this.page() - 1) * this.pageSize;
    return this.visibleProducts().slice(start, start + this.pageSize);
  });
  readonly hero = viewChild<ElementRef<HTMLElement>>('hero');
  readonly heroBack = viewChild<ElementRef<HTMLButtonElement>>('heroBack');
  readonly heroNext = viewChild<ElementRef<HTMLButtonElement>>('heroNext');
  readonly heroPages = viewChild<ElementRef<HTMLElement>>('heroPages');
  private readonly destroy = inject(DestroyRef);
  readonly price = formatPrice;
  readonly slides = [
    { title: 'Shop mobile accessories', text: 'Find charging essentials, wireless audio and mobile accessories for your shop.', category: '', tile: '' },
    { title: 'Wireless audio', text: 'Browse earbuds and portable speakers.', category: 'audio', tile: 'speaker' },
    { title: 'Charging essentials', text: 'Stock up on adapters and cables.', category: 'charging', tile: 'charger' },
  ];

  constructor() {
    if (this.home) this.store.offers().pipe(takeUntilDestroyed()).subscribe({ next: result => this.offers.set(result.offers), error: () => this.offers.set([]) });
    this.route.queryParamMap.pipe(switchMap(params => {
      this.page.set(1);
      this.query.set(params.get('q') ?? '');
      this.category.set(params.get('category') ?? '');
      this.subcategory.set(params.get('subcategory') ?? '');
      return this.store.catalogue(this.query(), this.category(), this.subcategory()).pipe(
        catchError(error => of({ categories: this.state().categories, subcategories: this.state().subcategories, products: [], error: errorMessage(error) })),
        startWith({ categories: this.state().categories, subcategories: this.state().subcategories, products: [], loading: true }),
      );
    }), takeUntilDestroyed()).subscribe(value => this.state.set(value));
  }

  ngAfterViewInit() {
    const element = this.hero()?.nativeElement;
    if (!element) return;
    const slider = new Swiper(element, {
      modules: [A11y, Navigation, Pagination],
      rewind: true,
      speed: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350,
      navigation: { prevEl: this.heroBack()?.nativeElement, nextEl: this.heroNext()?.nativeElement },
      pagination: { el: this.heroPages()?.nativeElement, clickable: true },
    });
    this.destroy.onDestroy(() => slider.destroy());
  }
}

@Component({ imports: [RouterLink], template: `
  <section class="shell page-block">
    <a class="back-link" routerLink="/shop">← All products</a>
    @if (state().loading) { <p role="status">Loading product…</p> }
    @if (state().error) { <p role="alert">{{ state().error }}</p> }
    @if (state().product; as product) {
      <div class="product-detail">
        <div>
          <div class="product-photo">@if (photo(); as item) { <img [src]="item.image" [alt]="item.alt" (error)="$any($event.target).hidden = true" (load)="$any($event.target).hidden = false"> }</div>
          @if (photos().length > 1) {
            <div class="gallery-options" aria-label="Product images">@for (item of photos(); track $index) {
              <button type="button" class="gallery-thumb product-photo" [attr.aria-pressed]="$index === selectedPhoto()" [attr.aria-label]="item.alt || 'Product photo ' + ($index + 1)" (click)="selectedPhoto.set($index)">
                <img [src]="item.image" alt="" loading="lazy" (error)="$any($event.target).hidden = true" (load)="$any($event.target).hidden = false">
              </button>
            }</div>
          }
        </div>
        <div><h1>{{ product.name }}</h1>
          @if (product.brand || product.sku) { <p>{{ product.brand }} @if (product.sku) { <span> · SKU {{ product.sku }}</span> }</p> }
          <p class="detail-price">{{ price(product.price) }} <small>per unit</small> @if (product.originalPrice && product.originalPrice > product.price) { <s class="regular-price">{{ price(product.originalPrice) }}</s> }</p>
          <p>Minimum order {{ product.minimum }} · {{ product.stock >= product.minimum ? 'In stock' : 'Unavailable' }}</p>
          @if (product.stock >= product.minimum) {
            <form class="detail-actions" (submit)="$event.preventDefault(); store.add(product, quantity.valueAsNumber)">
              <label class="quantity">Quantity<input #quantity type="number" [min]="product.minimum" [max]="product.stock" [value]="product.minimum" required></label>
              <button class="button primary" type="submit">Add to cart</button>
            </form>
          }
          <button type="button" class="button secondary detail-wishlist" [attr.aria-pressed]="store.wishlist().includes(product.slug)" (click)="store.toggleWishlist(product)">
            {{ store.wishlist().includes(product.slug) ? 'Remove from wishlist' : 'Add to wishlist' }}
          </button>
        </div>
      </div>
      <div class="product-description"><h2>Description</h2><p>{{ product.description }}</p></div>
      @if (specifications().length) {
        <div class="product-description"><h2>Specifications</h2><dl class="product-specs">@for (spec of specifications(); track spec.key) { <div><dt>{{ spec.key }}</dt><dd>{{ spec.value }}</dd></div> }</dl></div>
      }
    }
  </section>` })
export class ProductPage {
  readonly store = inject(Store);
  readonly state = signal<{ product?: Product; loading?: boolean; error?: string }>({ loading: true });
  readonly price = formatPrice;
  readonly selectedPhoto = signal(0);
  readonly photos = computed<GalleryImage[]>(() => {
    const product = this.state().product;
    if (!product) return [];
    const gallery = (product.gallery ?? []).filter(item => item.image !== product.image);
    return product.image ? [{ image: product.image, alt: product.name }, ...gallery] : gallery;
  });
  readonly photo = computed(() => this.photos()[this.selectedPhoto()]);
  readonly specifications = computed(() => Object.entries(this.state().product?.specs ?? {}).map(([key, value]) => ({ key, value })));
  constructor() {
    inject(ActivatedRoute).paramMap.pipe(switchMap(params => this.store.product(params.get('slug') ?? '').pipe(
      catchError(error => of({ error: errorMessage(error) })), startWith({ loading: true }),
    )), takeUntilDestroyed()).subscribe(value => { this.state.set(value); this.selectedPhoto.set(0); });
  }
}

@Component({ imports: [RouterLink], template: `
  <section class="shell page-block"><a routerLink="/shop" class="back-link">← Continue shopping</a><h1>Your cart</h1>
    @if (!store.count()) { <p>Your cart is empty.</p><a routerLink="/shop" class="button primary">Browse products</a> }
    @else {
      @if (state().loading) { <p role="status">Checking your cart…</p> }
      @if (state().error) { <p role="alert">{{ state().error }}</p><button class="button secondary" (click)="refresh.next()">Try again</button> }
      @if (state().quote; as quote) {
        <div class="cart-layout"><div class="cart-items" aria-label="Cart items">
          <div class="cart-item cart-columns" aria-hidden="true"><span>Product</span><span>Quantity</span><span>Total</span></div>
          @for (line of quote.lines; track line.slug) {
            <div class="cart-item">
              <div class="cart-product">
              <span class="product-photo" aria-hidden="true">@if (line.product?.image; as photo) { <img [src]="photo" alt="" (error)="$any($event.target).hidden = true"> }</span>
              <div>@if (line.product; as product) { <a [routerLink]="['/products', product.slug]"><strong>{{ product.name }}</strong></a><p>{{ price(product.price) }} each · Minimum {{ product.minimum }}</p> }
              @else { <strong>{{ line.slug }}</strong> }
              @if (line.issue) { <p role="alert" class="field-error">{{ line.issue }}</p> }</div>
              </div>
              <label class="quantity">Quantity<input #quantity type="number" min="1" max="100000" [value]="line.quantity" (change)="change(line.slug, quantity, line.quantity, line.product)"></label>
              <div><strong>{{ line.total === null ? '—' : price(line.total) }}</strong><button class="remove" (click)="update(line.slug, 0, line.product)">Remove</button></div>
            </div>
          }
        </div><aside class="cart-summary"><h2>Summary</h2><div class="summary-total"><span>Subtotal</span><strong>{{ quote.subtotal === null ? 'Review your items' : price(quote.subtotal) }}</strong></div>
          @if (quote.valid && quote.lines.length) { <a routerLink="/checkout" class="button primary">Proceed to checkout</a> } @else { <p>Resolve the cart issues to continue.</p> }
        </aside></div>
      }
    }
  </section>` })
export class CartPage {
  readonly store = inject(Store);
  private readonly toasts = inject(Toasts);
  readonly refresh = new Subject<void>();
  readonly state = signal<{ quote?: CartQuote; loading?: boolean; error?: string }>({ loading: true });
  readonly price = formatPrice;
  constructor() {
    this.refresh.pipe(startWith(undefined), switchMap(() => this.store.quote().pipe(
      map(quote => ({ quote })), catchError(error => of({ error: errorMessage(error) })), startWith({ loading: true }),
    )), takeUntilDestroyed(inject(DestroyRef))).subscribe(value => this.state.set(value));
  }
  update(slug: string, quantity: number, product?: Product) {
    if (this.store.updateCart(slug, quantity, product)) this.refresh.next();
  }
  change(slug: string, input: HTMLInputElement, previous: number, product?: Product) {
    if (!input.validity.valid || !Number.isInteger(input.valueAsNumber)) {
      this.toasts.show('Enter a whole quantity between 1 and 100,000.', true);
    } else if (input.valueAsNumber === previous) return;
    else if (this.store.updateCart(slug, input.valueAsNumber, product)) {
      this.refresh.next();
      return;
    }
    input.value = String(previous);
  }
}

@Component({ imports: [RouterLink], template: `
  <section class="shell page-block"><a class="back-link" routerLink="/shop">← Continue shopping</a><h1>Your wishlist</h1>
    @if (!store.wishlist().length) { <p>Your wishlist is empty.</p><a routerLink="/shop" class="button primary">Browse products</a> }
    @else if (loading()) { <p role="status">Loading wishlist…</p> }
    @else if (error()) { <p role="alert">{{ error() }}</p><button type="button" class="button secondary" (click)="refresh()">Try again</button> }
    @else { <ul class="admin-list">
      @for (item of items(); track item.slug) {
        <li><div class="cart-product"><span class="product-photo" aria-hidden="true">@if (item.product?.image; as photo) { <img [src]="photo" alt="" (error)="$any($event.target).hidden = true"> }</span><div>
          @if (item.product; as product) { <a [routerLink]="['/products', item.slug]"><strong>{{ product.name }}</strong></a><p>{{ price(product.price) }} per unit</p> }
          @else { <strong>{{ item.slug }}</strong><p>Product unavailable</p> }
        </div></div><div class="form-actions flex-wrap">
          @if (item.product; as product) { <button type="button" class="button secondary" [disabled]="product.stock < product.minimum" (click)="store.add(product)">Add to cart</button> }
          <button type="button" class="button secondary" (click)="store.removeFromWishlist(item.slug, item.product?.name)">Remove</button>
        </div></li>
      }
    </ul> }
  </section>` })
export class WishlistPage {
  readonly store = inject(Store);
  private readonly products = signal<Product[]>([]);
  readonly items = computed(() => {
    const products = new Map(this.products().map(product => [product.slug, product]));
    return this.store.wishlist().map(slug => ({ slug, product: products.get(slug) }));
  });
  readonly loading = signal(false);
  readonly error = signal('');
  readonly price = formatPrice;

  constructor() { if (this.store.wishlist().length) this.refresh(); }

  refresh() {
    this.loading.set(true);
    this.error.set('');
    this.store.catalogue().subscribe({
      next: result => { this.products.set(result.products); this.loading.set(false); },
      error: error => { this.error.set(errorMessage(error)); this.loading.set(false); },
    });
  }
}

@Component({ imports: [RouterLink], template: `
  <section class="shell page-block missing-page">
    <div><h1>404 — Page not found</h1><p>The page may have moved or the link may have changed.</p><a routerLink="/shop" class="button primary">Browse products</a></div>
    <img src="/template-media/404.jpg" alt="" loading="lazy">
  </section>` })
export class NotFoundPage {}
