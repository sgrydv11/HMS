import { z } from 'zod';

export const categories = [
  { slug: 'audio', name: 'Audio' },
  { slug: 'charging', name: 'Charging' },
  { slug: 'mobile-accessories', name: 'Mobile accessories' },
  { slug: 'gadgets', name: 'Gadgets' },
];

export const slugInput = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const imageInput = z.string().max(255).regex(/^\/(?:uploads|media)\/(?:[\w-]+\/)*[\w.-]+\.(?:jpe?g|png|webp|avif|gif)(?:#[\w-]+)?$/i, 'Use a local image path under /uploads or /media.');
export const categoryInput = z.object({ slug: slugInput, name: z.string().trim().min(2).max(100), coverImage: imageInput.nullish() });
export const subcategoryInput = categoryInput.extend({ category: slugInput });
export const serialStatusInput = z.enum(['IN_STOCK', 'SOLD', 'RETURNED', 'DEFECTIVE']);
const serialIdentifier = z.string().trim().toUpperCase().min(1).max(100).regex(/^[A-Z0-9][A-Z0-9 ._/-]*$/);
export const serialInput = z.object({ primary: serialIdentifier, secondary: serialIdentifier.nullish(), status: serialStatusInput.default('IN_STOCK') });
export const productInput = z.object({
  slug: slugInput,
  category: slugInput,
  subcategory: slugInput,
  name: z.string().trim().min(2).max(150),
  brand: z.string().trim().min(1).max(50).nullable(),
  modelName: z.string().trim().min(1).max(150),
  sku: z.string().trim().toUpperCase().min(1).max(50),
  description: z.string().trim().min(5).max(2000),
  price: z.number().int().positive().max(100_000_000),
  stock: z.number().int().min(0).max(100_000),
  minimum: z.number().int().min(1).max(100_000),
  active: z.boolean(),
  image: imageInput.nullish(),
  serialized: z.boolean().default(false),
  specs: z.record(z.string().trim().min(1).max(80), z.union([z.string().max(500), z.number(), z.boolean()])).refine(value => Object.keys(value).length <= 40).default({}),
  gallery: z.array(z.object({ image: imageInput, alt: z.string().trim().max(150).default('') })).max(20).optional(),
});

export const demoProducts = [
  { slug: 'wireless-earbuds', category: 'audio', name: 'True Wireless Earbuds', description: 'Compact wireless earbuds with a pocket-sized charging case.', price: 64900, stock: 24, minimum: 2, active: true, image: '/media/demo-products.png#earbuds' },
  { slug: 'usb-c-wall-charger', category: 'charging', name: 'USB-C Wall Charger', description: 'A compact wall adapter for everyday USB-C charging.', price: 29900, stock: 52, minimum: 5, active: true, image: '/media/demo-products.png#charger' },
  { slug: 'clear-mobile-case', category: 'mobile-accessories', name: 'Clear Mobile Case', description: 'A slim transparent case with raised edges for compatible phones.', price: 14900, stock: 80, minimum: 10, active: true, image: '/media/demo-products.png#case' },
  { slug: 'portable-speaker', category: 'audio', name: 'Portable Bluetooth Speaker', description: 'A compact textured speaker for music at home or on the go.', price: 84900, stock: 18, minimum: 1, active: true, image: '/media/demo-products.png#speaker' },
  { slug: 'usb-desk-fan', category: 'gadgets', name: 'USB Desk Fan', description: 'A small USB-powered fan sized for a desk or counter.', price: 34900, stock: 30, minimum: 3, active: true },
];
