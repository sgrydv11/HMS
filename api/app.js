import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { categories as demoCategories, demoProducts, productInput, categoryInput, subcategoryInput, serialInput, serialStatusInput } from './catalogue.js';
import { hashPassword, verifyPassword } from './credentials.js';
import { cartInput, checkoutInput, quoteCart } from './checkout.js';
import { offerInput } from './offers.js';

const sessionAge = 8 * 60 * 60 * 1000;
const digest = token => createHash('sha256').update(token).digest('hex');
const loginInput = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });
const catalogueRoles = ['super_admin', 'manager', 'catalogue_staff'];

function failure(response, status, message) {
  return response.status(status).json({ error: { message } });
}

function publicProduct({ slug, category, subcategory, name, description, price, originalPrice, stock, minimum, image, active, brand, modelName, sku, serialized, specs, gallery }) {
  return { slug, category, subcategory, name, description, price, originalPrice, stock, minimum, image, active, brand, modelName, sku, serialized, specs, gallery };
}

export function createApp({ database, demo = true, production = false, staticDir } = {}) {
  const app = express();
  const api = express.Router();
  const cookieName = production ? '__Host-hms-staff' : 'hms-staff';
  const cookieOptions = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
  const dummyHash = database ? hashPassword(randomBytes(32).toString('hex')) : null;
  const loadCategories = async () => database ? database.categories() : demoCategories;
  const loadProducts = async ({ visible = true, category = '', subcategory = '', keyword = '', slugs = null } = {}) => database
    ? database.products({ visible, category, subcategory, keyword, slugs })
    : demoProducts.filter(product => !subcategory && (!visible || product.active) && (!category || product.category === category) &&
        (!keyword || `${product.name} ${product.description}`.toLowerCase().includes(keyword)) && (!slugs || slugs.includes(product.slug)));

  app.use(helmet({ strictTransportSecurity: production, contentSecurityPolicy: { directives: { upgradeInsecureRequests: production ? [] : null } } }));
  app.use('/api/v1', express.json({ limit: '48kb' }), api);

  api.get('/health', (_request, response) => response.json({ status: 'ok', catalogue: database ? 'database' : 'demo', database: database ? 'postgresql' : null }));
  api.get('/offers', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    const offers = await database?.offers({ publicOnly: true }) ?? [];
    response.json({ offers: offers.map(({ id, collection, title, endsAt, product }) => ({ id, collection, title, endsAt, product: publicProduct(product) })) });
  });
  api.get('/catalogue', async (request, response) => {
    const keyword = typeof request.query.q === 'string' ? request.query.q.trim().slice(0, 120).toLowerCase() : '';
    const category = typeof request.query.category === 'string' ? request.query.category : '';
    const subcategory = typeof request.query.subcategory === 'string' ? request.query.subcategory : '';
    const [categories, subcategories, products] = await Promise.all([loadCategories(), database?.subcategories() ?? [], loadProducts({ category, subcategory, keyword })]);
    response.json({ demo, categories, subcategories, products: products.map(publicProduct) });
  });

  api.get('/products/:slug', async (request, response) => {
    const { slug } = request.params;
    const product = database ? await database.product(slug)
      : demoProducts.find(item => item.slug === slug && item.active);
    if (!product) return failure(response, 404, 'Product not found.');
    response.json({ product: publicProduct(product) });
  });

  api.post('/cart/quote', async (request, response) => {
    const parsed = cartInput.safeParse(request.body);
    if (!parsed.success) return failure(response, 400, 'Provide a valid cart.');
    const slugs = parsed.data.map(line => line.slug);
    const quote = quoteCart(parsed.data, await loadProducts({ slugs }));
    response.json({ ...quote, lines: quote.lines.map(line => ({ ...line, product: line.product && publicProduct(line.product) })) });
  });

  api.post('/checkout', rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_request, response) => failure(response, 429, 'Too many checkout attempts. Please try again later.'),
  }), async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (!database) return failure(response, 503, 'Checkout is temporarily unavailable. Your cart is saved.');
    const parsed = checkoutInput.safeParse(request.body);
    if (!parsed.success) return failure(response, 400, 'Check your contact, delivery details, and cart.');
    const result = await database.placeOrder(parsed.data);
    if (result.error) return failure(response, 409, result.error);
    response.status(201).json(result);
  });

  function getToken(request) {
    const token = request.headers.cookie?.split(';').map(piece => piece.trim()).find(piece => piece.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null;
  }

  async function requireStaff(request, response, next) {
    response.set('Cache-Control', 'no-store');
    const token = getToken(request);
    if (!database || !token) return failure(response, 401, 'Staff sign-in required.');
    const staff = await database.authenticatedStaff(digest(token));
    if (!staff) return failure(response, 401, 'Staff sign-in required.');
    request.staff = staff;
    next();
  }

  function requireCatalogueRole(request, response, next) {
    if (!catalogueRoles.includes(request.staff.role)) return failure(response, 403, 'Catalogue permission required.');
    next();
  }

  api.post('/staff/login', rateLimit({ windowMs: 15 * 60_000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_request, response) => failure(response, 429, 'Too many sign-in attempts. Try again later.'),
  }), async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (!database) return failure(response, 503, 'Connect PostgreSQL and create a staff account to use the admin area.');
    const parsed = loginInput.safeParse(request.body);
    if (!parsed.success) return failure(response, 400, 'Enter a valid email and password.');
    const staff = await database.staffByEmail(parsed.data.email.toLowerCase());
    const verified = await verifyPassword(parsed.data.password, staff?.passwordHash ?? await dummyHash);
    if (!verified || !staff?.active) return failure(response, 401, 'The email or password was incorrect.');
    const existing = getToken(request);
    const token = randomBytes(32).toString('hex');
    await database.createSession({ tokenHash: digest(token), email: staff.email, expiresAt: new Date(Date.now() + sessionAge), previous: existing ? digest(existing) : null });
    response.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionAge });
    response.json({ email: staff.email, role: staff.role });
  });

  api.post('/staff/logout', requireStaff, async (request, response) => {
    await database.revokeSession(digest(getToken(request)));
    response.clearCookie(cookieName, cookieOptions).status(204).end();
  });
  api.get('/staff/session', requireStaff, (request, response) => response.json({ email: request.staff.email, role: request.staff.role }));

  api.get('/admin/order-requests', requireStaff, async (request, response) => {
    if (!['super_admin', 'manager', 'order_staff'].includes(request.staff.role)) return failure(response, 403, 'Order permission required.');
    response.json({ orders: await database.orderRequests() });
  });

  api.get('/admin/products', requireStaff, requireCatalogueRole, async (_request, response) => {
    response.json({ products: (await loadProducts({ visible: false })).map(publicProduct), categories: await loadCategories(), subcategories: await database.subcategories() });
  });

  api.get('/admin/offers', requireStaff, requireCatalogueRole, async (_request, response) => {
    response.json({ offers: await database.offers() });
  });

  async function saveOffer(request, response) {
    const id = request.params.id === undefined ? undefined : Number(request.params.id);
    if (id !== undefined && (!Number.isInteger(id) || id < 1 || id > 2147483647)) return failure(response, 400, 'Invalid offer ID.');
    const parsed = offerInput.safeParse(request.body);
    if (!parsed.success) return failure(response, 400, parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join(' '));
    const result = await database.saveOffer(parsed.data, id);
    if (!result) return failure(response, 400, 'Choose an existing product and offer. A published offer must be below the regular price.');
    response.status(id === undefined ? 201 : 200).json(result);
  }

  api.post('/admin/offers', requireStaff, requireCatalogueRole, saveOffer);
  api.put('/admin/offers/:id', requireStaff, requireCatalogueRole, saveOffer);

  api.post('/admin/categories', requireStaff, requireCatalogueRole, async (request, response) => {
    const parsed = categoryInput.safeParse(request.body);
    if (!parsed.success) return failure(response, 400, 'Enter a valid category name, slug, and optional local cover path.');
    response.status(201).json({ category: await database.addCategory(parsed.data) });
  });

  api.post('/admin/subcategories', requireStaff, requireCatalogueRole, async (request, response) => {
    const parsed = subcategoryInput.safeParse(request.body);
    if (!parsed.success) return failure(response, 400, 'Enter a valid parent category, name, slug, and optional local cover path.');
    response.status(201).json({ subcategory: await database.addSubcategory(parsed.data) });
  });

  async function readProductInput(request, response) {
    const parsed = productInput.safeParse(request.body);
    if (!parsed.success) {
      failure(response, 400, parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join(' '));
      return null;
    }
    if (!await database.subcategoryExists(parsed.data.category, parsed.data.subcategory)) {
      failure(response, 400, 'Choose a subcategory belonging to the selected category.');
      return null;
    }
    return parsed.data;
  }

  api.post('/admin/products', requireStaff, requireCatalogueRole, async (request, response) => {
    const input = await readProductInput(request, response);
    if (!input) return;
    if (!input.brand) return failure(response, 400, 'Enter a brand for the new product.');
    const product = await database.addProduct(input);
    response.status(201).json({ product: publicProduct(product) });
  });

  api.get('/admin/products/:slug/serials', requireStaff, requireCatalogueRole, async (request, response) => {
    response.json({ serials: await database.serials(request.params.slug) });
  });

  api.post('/admin/products/:slug/serials', requireStaff, requireCatalogueRole, async (request, response) => {
    const parsed = serialInput.safeParse(request.body);
    if (!parsed.success || parsed.data.primary === parsed.data.secondary) return failure(response, 400, 'Enter valid, distinct serial identifiers.');
    const serial = await database.addSerial(request.params.slug, parsed.data);
    if (!serial) return failure(response, 404, 'Product not found.');
    response.status(201).json({ serial });
  });

  api.patch('/admin/products/:slug/serials/:id', requireStaff, requireCatalogueRole, async (request, response) => {
    const id = Number(request.params.id);
    const parsed = serialStatusInput.safeParse(request.body?.status);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !parsed.success) return failure(response, 400, 'Choose a valid serial and stock status.');
    const serial = await database.setSerialStatus(request.params.slug, id, parsed.data);
    if (!serial) return failure(response, 404, 'Serial not found for this product.');
    response.json({ serial });
  });

  api.put('/admin/products/:slug', requireStaff, requireCatalogueRole, async (request, response) => {
    const input = await readProductInput(request, response);
    if (!input) return;
    const product = await database.updateProduct(request.params.slug, input);
    if (!product) return failure(response, 404, 'Product not found.');
    response.json({ product: publicProduct(product) });
  });

  api.use((_request, response) => failure(response, 404, 'API endpoint not found.'));
  app.use('/api', (_request, response) => failure(response, 404, 'API endpoint not found.'));
  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir));
    app.get('/{*path}', (request, response, next) => {
      if (request.path.split('/').at(-1).includes('.')) return next();
      response.sendFile(join(staticDir, 'index.html'));
    });
  }
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.code === '23505') return failure(response, 409, error.constraint === 'serial_identifiers_pkey'
      ? 'That IMEI or serial is already registered.' : 'That slug, name, or SKU is already used.');
    if (error.code === 'HMS_SERIALIZED') return failure(response, 409, error.message);
    if (error.code === '23503') return failure(response, 409, 'The related record is unavailable.');
    if (error.status === 413) return failure(response, 413, 'The request is too large.');
    if (error.type === 'entity.parse.failed') return failure(response, 400, 'Invalid JSON request.');
    console.error('Request failed:', error.name);
    failure(response, 500, 'Something went wrong. Try again later.');
  });
  return app;
}
