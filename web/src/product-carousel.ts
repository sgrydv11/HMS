import { AfterViewInit, Component, DestroyRef, ElementRef, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import Swiper from 'swiper';
import { A11y, Navigation, Pagination } from 'swiper/modules';
import { Product, formatPrice } from './store';

@Component({
  selector: 'hms-product-carousel',
  imports: [RouterLink],
  template: `
    <section class="shell featured-products" [attr.aria-labelledby]="headingId()">
      <div class="section-heading">
        <h2 [id]="headingId()">{{ heading() }}</h2>
        <a class="back-link" routerLink="/shop">View all →</a>
      </div>
      <div class="featured-rail swiper" #rail>
        <div class="swiper-wrapper">
          @for (product of products(); track product.slug) {
            <div class="swiper-slide">
              <a class="featured-product" [routerLink]="['/products', product.slug]">
                <div class="featured-product-copy">
                  @if (product.offerTitle || product.brand) { <p>{{ product.offerTitle || product.brand }}</p> }
                  <h3>{{ product.name }}</h3>
                  <strong>{{ price(product.price) }} <small>/ unit</small></strong>
                  @if (product.originalPrice && product.originalPrice > product.price) { <s class="featured-regular-price">{{ price(product.originalPrice) }}</s> }
                  <span class="featured-product-cta">View product <span aria-hidden="true">→</span></span>
                </div>
                <div class="product-photo featured-product-image" aria-hidden="true">
                  <img [src]="product.image" alt="" width="512" height="512" loading="lazy" (error)="$any($event.target).hidden = true" (load)="$any($event.target).hidden = false">
                </div>
              </a>
            </div>
          }
        </div>
        <div class="featured-rail-controls">
          <button #previous class="featured-rail-arrow" type="button" aria-label="Previous products">‹</button>
          <div #pagination class="swiper-pagination"></div>
          <button #next class="featured-rail-arrow" type="button" aria-label="Next products">›</button>
        </div>
      </div>
    </section>`,
})
export class ProductCarousel implements AfterViewInit {
  readonly products = input.required<(Product & { offerTitle?: string })[]>();
  readonly heading = input('Featured products');
  readonly headingId = input('featured-products-title');
  readonly price = formatPrice;
  private readonly rail = viewChild.required<ElementRef<HTMLElement>>('rail');
  private readonly previous = viewChild.required<ElementRef<HTMLButtonElement>>('previous');
  private readonly next = viewChild.required<ElementRef<HTMLButtonElement>>('next');
  private readonly pagination = viewChild.required<ElementRef<HTMLElement>>('pagination');
  private readonly destroy = inject(DestroyRef);

  ngAfterViewInit() {
    const swiper = new Swiper(this.rail().nativeElement, {
      modules: [A11y, Navigation, Pagination],
      slidesPerView: 1.13,
      spaceBetween: 12,
      speed: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350,
      breakpoints: {
        640: { slidesPerView: 1.8, spaceBetween: 16 },
        900: { slidesPerView: 2.28, spaceBetween: 20 },
        1280: { slidesPerView: 2.65, spaceBetween: 24 },
      },
      navigation: { prevEl: this.previous().nativeElement, nextEl: this.next().nativeElement },
      pagination: { el: this.pagination().nativeElement, clickable: true },
      a11y: { prevSlideMessage: 'Previous products', nextSlideMessage: 'Next products', paginationBulletMessage: 'Go to product group {{index}}' },
    });
    this.destroy.onDestroy(() => swiper.destroy());
  }
}
