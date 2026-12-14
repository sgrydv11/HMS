import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { JsonPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { OffersAdmin } from './offers-admin';
import { Category, OrderRequest, Product, ProductSerial, SerialStatus, Staff, StaffApi, Subcategory, errorMessage, formatPrice, serialStatuses } from './store';

@Component({ imports: [RouterLink, JsonPipe, OffersAdmin], templateUrl: './admin.html' })
export class AdminPage {
  private readonly api = inject(StaffApi);
  readonly staff = signal<Staff | null>(null);
  readonly products = signal<Product[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly subcategories = signal<Subcategory[]>([]);
  readonly editor = signal<Product | null>(null);
  readonly categoryEditor = signal<'category' | 'subcategory' | null>(null);
  readonly parentCategory = signal('');
  readonly productCategory = signal('');
  readonly productSubcategory = signal('');
  readonly draftName = signal('');
  readonly customSlug = signal<string | null>(null);
  readonly draftSlug = computed(() => this.customSlug() ?? this.draftName().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-|-$/g, ''));
  readonly savedGroup = signal<{ category: string; subcategory?: string } | null>(null);
  readonly serialized = signal(false);
  readonly productSubcategories = computed(() => this.subcategories().filter(item => item.category === this.productCategory()));
  readonly inventory = signal<Product | null>(null);
  readonly serials = signal<ProductSerial[]>([]);
  readonly serialStatuses = serialStatuses;
  readonly originalSlug = signal<string | null>(null);
  readonly busy = signal(true);
  readonly status = signal('');
  readonly error = signal('');
  readonly price = formatPrice;
  readonly canManage = () => ['super_admin', 'manager', 'catalogue_staff'].includes(this.staff()?.role ?? '');
  readonly canViewOrders = () => ['super_admin', 'manager', 'order_staff'].includes(this.staff()?.role ?? '');
  readonly orders = signal<OrderRequest[] | null>(null);
  readonly offersOpen = signal(false);
  readonly viewingCatalogue = computed(() => !this.editor() && !this.categoryEditor() && !this.inventory());

  constructor() { void this.restore(); }

  private async restore() {
    await this.run(async () => {
      try { this.staff.set(await this.api.session()); }
      catch (error) {
        if (error instanceof HttpErrorResponse && error.status === 401) return;
        throw error;
      }
      await this.refresh();
    });
  }

  async login(event: Event) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const fields = new FormData(form);
    await this.run(async () => {
      this.staff.set(await this.api.login(String(fields.get('email')).trim(), String(fields.get('password'))));
      form.reset();
      await this.refresh();
    });
  }

  async logout() {
    await this.run(async () => {
      await this.api.logout();
      this.staff.set(null);
      this.products.set([]);
      this.categories.set([]);
      this.subcategories.set([]);
      this.showCatalogue();
    });
  }

  showCatalogue() {
    this.editor.set(null);
    this.categoryEditor.set(null);
    this.inventory.set(null);
    this.serials.set([]);
    this.orders.set(null);
    this.offersOpen.set(false);
    this.savedGroup.set(null);
    this.status.set('');
    this.error.set('');
  }

  async openOrders() {
    this.showCatalogue();
    await this.run(async () => this.orders.set((await this.api.orderRequests()).orders));
  }

  openGroup(kind: 'category' | 'subcategory', parent = '') {
    this.showCatalogue();
    this.parentCategory.set(parent);
    this.draftName.set('');
    this.customSlug.set(null);
    this.categoryEditor.set(kind);
  }

  edit(product?: Product, category = '', subcategory = '') {
    this.showCatalogue();
    this.originalSlug.set(product?.slug ?? null);
    this.productCategory.set(product?.category ?? category);
    this.productSubcategory.set(product?.subcategory ?? subcategory);
    this.draftName.set(product?.name ?? '');
    this.customSlug.set(product?.slug ?? null);
    this.serialized.set(product?.serialized ?? false);
    this.editor.set(product ?? { slug: '', name: '', category: '', description: '', price: 0, stock: 0, minimum: 1, active: false });
  }

  async saveCategory(event: Event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const category = { name: String(data.get('name')), slug: String(data.get('slug')), coverImage: String(data.get('coverImage')).trim() || null };
    await this.run(async () => {
      if (this.categoryEditor() === 'subcategory') {
        const parent = String(data.get('category'));
        await this.api.addSubcategory({ ...category, category: parent });
        this.savedGroup.set({ category: parent, subcategory: category.slug });
      } else {
        await this.api.addCategory(category);
        this.savedGroup.set({ category: category.slug });
      }
      this.categoryEditor.set(null);
      this.status.set(`${category.name} saved.`);
      await this.refresh();
    });
  }

  async save(event: Event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const name = String(data.get('name'));
    const [rupees, paise = ''] = String(data.get('price')).split('.');
    const gallery = String(data.get('gallery')).split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
      const [image, ...alt] = line.split('|');
      return { image: image.trim(), alt: alt.join('|').trim() };
    });
    const product = {
      name, slug: String(data.get('slug')), category: String(data.get('category')),
      subcategory: String(data.get('subcategory')), brand: String(data.get('brand')).trim() || null,
      modelName: String(data.get('modelName')), sku: String(data.get('sku')),
      description: String(data.get('description')), stock: Number(data.get('stock')), gallery,
      image: String(data.get('image')).trim() || null, serialized: this.serialized(),
      price: Number(rupees) * 100 + Number(paise.padEnd(2, '0')), minimum: Number(data.get('minimum')),
      active: data.has('active'),
    };
    await this.run(async () => {
      let specs;
      try { specs = JSON.parse(String(data.get('specs')).trim() || '{}'); }
      catch { this.error.set('Specifications must be a JSON object, for example {"storage":"128GB"}.'); return; }
      await this.api.save({ ...product, specs }, this.originalSlug());
      this.editor.set(null);
      this.status.set(`${name} saved.`);
      await this.refresh();
    });
  }

  galleryText(product: Product) { return (product.gallery ?? []).map(photo => `${photo.image} | ${photo.alt ?? ''}`).join('\n'); }
  childrenOf(category: string) { return this.subcategories().filter(item => item.category === category); }

  async openInventory(product: Product) {
    this.showCatalogue();
    await this.run(async () => {
      this.serials.set((await this.api.serials(product.slug)).serials);
      this.inventory.set(product);
    });
  }

  async addSerial(event: Event, product: Product) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);
    await this.run(async () => {
      await this.api.addSerial(product.slug, { primary: String(data.get('primary')), secondary: String(data.get('secondary')).trim() || null, status: 'IN_STOCK' });
      form.reset();
      this.serials.set((await this.api.serials(product.slug)).serials);
      await this.refresh();
    });
  }

  async changeSerial(product: Product, serial: ProductSerial, select: HTMLSelectElement) {
    const status = select.value as SerialStatus;
    await this.run(async () => {
      await this.api.setSerialStatus(product.slug, serial.id, status);
      this.serials.update(rows => rows.map(row => row.id === serial.id ? { ...row, status } : row));
      await this.refresh();
    });
    select.value = this.serials().find(row => row.id === serial.id)?.status ?? serial.status;
  }

  private async refresh() {
    if (!this.canManage()) return;
    const { products, categories, subcategories } = await this.api.products();
    this.products.set(products);
    this.categories.set(categories);
    this.subcategories.set(subcategories);
  }

  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    this.error.set('');
    this.status.set('');
    try { await action(); }
    catch (error) { this.error.set(errorMessage(error)); }
    finally { this.busy.set(false); }
  }
}
