import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { productInput } from './catalogue.js';

export const cartInput = z.array(z.object({ slug: productInput.shape.slug, quantity: z.number().int().min(1).max(100_000) })).max(50)
  .refine(lines => new Set(lines.map(line => line.slug)).size === lines.length);

export const checkoutInput = z.object({
  requestId: z.uuid(),
  cart: cartInput.refine(lines => lines.length > 0),
  subtotal: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(/^\+?[\d ()-]{7,24}$/).refine(phone => /^\d{7,15}$/.test(phone.replace(/\D/g, ''))),
    email: z.email().max(254).or(z.literal('')),
    address: z.string().trim().min(5).max(250),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().regex(/^\d{6}$/),
  }),
});

export function quoteCart(cart, products) {
  const available = new Map(products.map(product => [product.slug, product]));
  const lines = cart.map(({ slug, quantity }) => {
    const product = available.get(slug);
    let issue;
    if (!product || product.stock < product.minimum) issue = 'Currently unavailable.';
    else if (quantity < product.minimum) issue = `Minimum order is ${product.minimum} units.`;
    else if (quantity > product.stock) issue = `Only ${product.stock} units are available.`;
    return { slug, quantity, product, issue, total: issue ? null : product.price * quantity };
  });
  const valid = lines.every(line => line.total !== null);
  return { lines, valid, subtotal: valid ? lines.reduce((sum, line) => sum + line.total, 0) : null };
}

export const orderSchema = `CREATE TABLE guest_order_requests (
  reference uuid PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE,
  payload_hash char(64) NOT NULL,
  customer jsonb NOT NULL,
  items jsonb NOT NULL,
  subtotal bigint NOT NULL CHECK (subtotal > 0),
  status text NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (status = 'PENDING_REVIEW'),
  created_at timestamptz NOT NULL DEFAULT now()
)`;

export async function createOrderRequest(run, input, loadProducts) {
  const cart = [...input.cart].sort((a, b) => a.slug.localeCompare(b.slug));
  const hash = createHash('sha256').update(JSON.stringify({ cart, subtotal: input.subtotal, customer: input.customer })).digest('hex');
  const receiptFields = 'reference, subtotal, status, payload_hash';
  const lookup = () => run(`SELECT ${receiptFields} FROM guest_order_requests WHERE request_id = $1`, [input.requestId]);
  let { rows: [order] } = await lookup();
  if (!order) {
    const quote = quoteCart(cart, await loadProducts(run, cart.map(line => line.slug)));
    if (!quote.valid || quote.subtotal !== input.subtotal) {
      return { error: 'Cart prices or availability changed. Review your cart and try again.' };
    }
    const items = quote.lines.map(({ product, quantity, total }) => ({ slug: product.slug, name: product.name, sku: product.sku, quantity, unitPrice: product.price, total }));
    ({ rows: [order] } = await run(`INSERT INTO guest_order_requests (reference, request_id, payload_hash, customer, items, subtotal)
      VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (request_id) DO NOTHING RETURNING ${receiptFields}`,
    [randomUUID(), input.requestId, hash, JSON.stringify(input.customer), JSON.stringify(items), quote.subtotal]));
    if (!order) ({ rows: [order] } = await lookup());
  }
  if (order.payload_hash !== hash) return { error: 'This checkout was already submitted. Reopen checkout to send a different request.' };
  return { order: { reference: order.reference, subtotal: Number(order.subtotal), status: order.status } };
}
