import { provideHttpClient } from '@angular/common/http';
import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouterOutlet, provideRouter, withInMemoryScrolling } from '@angular/router';
import { AdminPage } from './admin';
import { CartPage, CataloguePage, NotFoundPage, ProductPage, StoreLayout, WishlistPage } from './storefront';
import { CheckoutPage } from './checkout';
import { ToastOutlet } from './toasts';

@Component({ selector: 'hms-root', imports: [RouterOutlet, ToastOutlet], template: '<router-outlet /><hms-toasts />' })
class App {}

bootstrapApplication(App, {
  providers: [provideHttpClient(), provideRouter([
    { path: 'admin', component: AdminPage, title: 'Staff | Hidayah Mobile Shop' },
    { path: '', component: StoreLayout, children: [
      { path: '', component: CataloguePage, title: 'Hidayah Mobile Shop', data: { home: true } },
      { path: 'shop', component: CataloguePage, title: 'All products | Hidayah Mobile Shop' },
      { path: 'products/:slug', component: ProductPage, title: 'Product | Hidayah Mobile Shop' },
      { path: 'cart', component: CartPage, title: 'Your cart | Hidayah Mobile Shop' },
      { path: 'wishlist', component: WishlistPage, title: 'Your wishlist | Hidayah Mobile Shop' },
      { path: 'checkout', component: CheckoutPage, title: 'Checkout | Hidayah Mobile Shop' },
      { path: '**', component: NotFoundPage, title: 'Page not found | Hidayah Mobile Shop' },
    ] },
  ], withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }))],
}).catch(error => console.error(error));
