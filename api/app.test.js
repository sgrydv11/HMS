import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { before, after, test } from 'node:test';
import { createApp } from './app.js';
import { hashPassword, verifyPassword } from './credentials.js';
import { connectDatabase } from './database.js';
import { electronicsSample } from './electronics-sample.js';
import { expandedCatalogue } from './expanded-catalogue.js';
import { seedDemoCatalogueProducts } from './demo-catalogue-products.js';

let server;
let origin;

before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

function post(path, body) {
  return fetch(`${origin}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

test('guest catalogue supports category and keyword filters', async () => {
  const response = await fetch(`${origin}/catalogue?category=audio&q=earbuds`);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.demo, true);
  assert.deepEqual(payload.products.map(product => product.slug), ['wireless-earbuds']);
  assert.equal((await fetch(`${origin}/products/missing-item`)).status, 404);
});

test('guest cart uses stored prices and enforces wholesale minimum quantities and stock', async () => {
  const valid = await post('/cart/quote', [{ slug: 'wireless-earbuds', quantity: 2, price: 1 }]);
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).subtotal, 129800);
  for (const quantity of [1, 25]) {
    const invalid = await post('/cart/quote', [{ slug: 'wireless-earbuds', quantity }]);
    const quote = await invalid.json();
    assert.equal(quote.valid, false);
    assert.equal(quote.subtotal, null);
    assert.ok(quote.lines[0].issue);
  }
  const repeated = await post('/cart/quote', Array(2).fill({ slug: 'wireless-earbuds', quantity: 2 }));
  assert.equal(repeated.status, 400);
});

test('admin catalogue APIs reject requests without a staff session', async () => {
  assert.equal((await fetch(`${origin}/admin/products`)).status, 401);
  assert.equal((await post('/admin/products', {})).status, 401);
  const response = await post('/staff/login', { email: 'staff@example.com', password: 'test-only' });
  assert.equal(response.status, 503);
  assert.equal(response.headers.has('set-cookie'), false);
});

test('staff passwords use unique salts and can be verified', async () => {
  const first = await hashPassword('test-only password');
  const second = await hashPassword('test-only password');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('test-only password', first), true);
  assert.equal(await verifyPassword('wrong password', first), false);
});

test('PostgreSQL-backed staff can publish products and permissions follow the staff role', async () => {
  const database = await connectDatabase({ url: process.env.HMS_TEST_DATABASE_URL });
  const persistentServer = createApp({ database }).listen(0, '127.0.0.1');
  try {
    await once(persistentServer, 'listening');
    const base = `http://127.0.0.1:${persistentServer.address().port}/api/v1`;
    const email = 'staff@example.com';
    const password = 'catalogue-test-only';
    await database.seed({ staff: { email, passwordHash: await hashPassword(password), role: 'catalogue_staff' } });
    const login = await fetch(`${base}/staff/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    const setCookie = login.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    const cookie = setCookie.split(';')[0];
    const write = (path, body, method = 'POST') => fetch(`${base}${path}`, {
      method, headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal((await write('/admin/categories', { slug: 'audio', name: 'Audio' })).status, 201);
    assert.equal((await write('/admin/subcategories', { slug: 'speakers', category: 'audio', name: 'Speakers' })).status, 201);
    assert.equal((await write('/admin/products', {
      slug: 'test-speaker', name: 'Test Speaker', category: 'audio', description: 'Temporary integration test product',
      subcategory: 'speakers', brand: 'Test Brand', modelName: 'Test Speaker', sku: 'TEST-SPEAKER',
      price: 50000, stock: 5, minimum: 1, active: true, specs: { ports: 2 }, gallery: [{ image: '/uploads/products/test.jpg', alt: 'Front' }],
    })).status, 201);
    const catalogue = await fetch(`${base}/catalogue`);
    assert.deepEqual((await catalogue.json()).products.map(product => product.slug), ['test-speaker']);
    const filtered = await fetch(`${base}/catalogue?category=audio&subcategory=speakers&q=TEST-SPEAKER`);
    assert.equal((await filtered.json()).products.length, 1);
    const quote = await write('/cart/quote', [{ slug: 'test-speaker', quantity: 2 }]);
    assert.equal((await quote.json()).subtotal, 100000);
    const orderRequest = {
      requestId: randomUUID(), cart: [{ slug: 'test-speaker', quantity: 2 }], subtotal: 100000,
      customer: { name: 'Test Customer', phone: '9000000000', email: '', address: 'Test address', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' },
    };
    const checkout = input => fetch(`${base}/checkout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    assert.equal((await checkout({ ...orderRequest, subtotal: 1 })).status, 409);
    assert.equal((await checkout({ ...orderRequest, cart: [{ slug: 'test-speaker', quantity: 6 }] })).status, 409);
    const submissions = await Promise.all([checkout(orderRequest), checkout(orderRequest)]);
    assert.deepEqual(submissions.map(response => response.status), [201, 201]);
    const [firstReceipt, retryReceipt] = await Promise.all(submissions.map(response => response.json()));
    assert.deepEqual(firstReceipt, retryReceipt);
    assert.equal(firstReceipt.order.status, 'PENDING_REVIEW');
    assert.equal(firstReceipt.order.subtotal, 100000);
    assert.equal('customer' in firstReceipt.order, false);
    assert.equal((await checkout({ ...orderRequest, customer: { ...orderRequest.customer, city: 'Pune' } })).status, 409);
    assert.equal((await fetch(`${base}/admin/order-requests`)).status, 401);
    assert.equal((await fetch(`${base}/admin/order-requests`, { headers: { Cookie: cookie } })).status, 403);
    assert.equal((await write('/admin/categories', { slug: 'audio', name: 'Audio' })).status, 409);
    await database.seed(electronicsSample);
    await database.seed(electronicsSample);
    await database.query("UPDATE categories SET cover_image = '/uploads/categories/old.jpg' WHERE slug = 'audio'");
    await database.seed(expandedCatalogue);
    await database.seed(expandedCatalogue);
    const groups = await (await fetch(`${base}/catalogue`)).json();
    assert.equal(groups.categories.length, 8);
    assert.equal(groups.subcategories.length, 52); // Includes the staff-created Speakers subcategory.
    assert.equal(groups.categories.find(item => item.slug === 'audio').coverImage, '/uploads/categories/audio.jpg');
    assert.equal(groups.subcategories.find(item => item.category === 'charging' && item.slug === 'general').coverImage, '/uploads/subcategories/charging-general.jpg');
    assert.equal(groups.products.find(item => item.slug === 'test-speaker').subcategory, 'speakers');
    await seedDemoCatalogueProducts(database);
    await seedDemoCatalogueProducts(database);
    const demoGroups = await database.products();
    const demoCounts = new Map();
    for (const product of demoGroups.filter(item => item.sku.startsWith('HMS-DEMO-'))) {
      assert.equal(product.image, null);
      const key = `${product.category}/${product.subcategory}`;
      demoCounts.set(key, (demoCounts.get(key) ?? 0) + 1);
    }
    assert.equal(demoCounts.size, groups.subcategories.length);
    assert.ok([...demoCounts.values()].every(count => count === 10));
    assert.equal(demoGroups.find(item => item.slug === 'test-speaker').price, 50000);
    const liveOffer = {
      collection: 'today', title: 'Speaker offer', productSlug: 'test-speaker', price: 45000, active: true,
      startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    };
    const liveWrite = await write('/admin/offers', liveOffer);
    assert.equal(liveWrite.status, 201);
    const { id: offerId } = await liveWrite.json();
    assert.equal((await write('/admin/offers', { ...liveOffer, price: 50000 })).status, 400);
    const scheduled = { ...liveOffer, collection: 'week', price: 40000, startsAt: new Date(Date.now() + 60_000).toISOString() };
    assert.equal((await write('/admin/offers', scheduled)).status, 201);
    const offers = async () => (await (await fetch(`${base}/offers`)).json()).offers;
    assert.deepEqual((await offers()).map(offer => [offer.collection, offer.product.price]), [['today', 45000]]);
    const offerQuote = await write('/cart/quote', [{ slug: 'test-speaker', quantity: 2 }]);
    assert.equal((await offerQuote.json()).subtotal, 90000);
    assert.equal((await checkout({ ...orderRequest, requestId: randomUUID(), subtotal: 90000 })).status, 201);
    assert.equal((await write(`/admin/offers/${offerId}`, { ...liveOffer, price: 42000 }, 'PUT')).status, 200);
    assert.equal((await offers())[0].product.price, 42000);
    assert.equal((await write(`/admin/offers/${offerId}`, { ...liveOffer, active: false }, 'PUT')).status, 200);
    assert.deepEqual(await offers(), []);
    assert.equal((await checkout({ ...orderRequest, requestId: randomUUID(), subtotal: 84000 })).status, 409);
    assert.equal((await fetch(`${base}/admin/offers`)).status, 401);
    const phonePath = '/products/iphone-16-128gb';
    const phone = (await (await fetch(base + phonePath)).json()).product;
    assert.equal(phone.stock, 1);
    assert.equal(phone.gallery.length, 2);
    assert.equal(phone.specs.storage, '128GB');
    assert.doesNotMatch(JSON.stringify(phone), /359012345678901/);
    const serialPath = `/admin${phonePath}/serials`;
    assert.equal((await fetch(base + serialPath)).status, 401);
    const { serials } = await (await fetch(base + serialPath, { headers: { Cookie: cookie } })).json();
    assert.equal(serials.length, 2);
    assert.equal((await write(serialPath, { primary: serials[0].secondary })).status, 409);
    assert.equal((await write(`${serialPath}/${serials[0].id}`, { status: 'SOLD' }, 'PATCH')).status, 200);
    const phoneQuote = await write('/cart/quote', [{ slug: phone.slug, quantity: 1 }]);
    assert.equal((await phoneQuote.json()).valid, false);
    await database.query("UPDATE staff SET role = 'order_staff' WHERE email = $1", [email]);
    const orders = await fetch(`${base}/admin/order-requests`, { headers: { Cookie: cookie } });
    assert.equal(orders.status, 200);
    assert.equal(orders.headers.get('cache-control'), 'no-store');
    const { orders: requests } = await orders.json();
    assert.equal(requests.filter(order => order.reference === firstReceipt.order.reference).length, 1);
    assert.equal(requests.find(order => order.reference === firstReceipt.order.reference).items[0].sku, 'TEST-SPEAKER');
    assert.equal((await fetch(`${base}/admin/products`, { headers: { Cookie: cookie } })).status, 403);
    assert.equal((await fetch(`${base}/admin/offers`, { headers: { Cookie: cookie } })).status, 403);
    assert.equal((await fetch(base + serialPath, { headers: { Cookie: cookie } })).status, 403);
    assert.equal((await write('/staff/logout', {})).status, 204);
    assert.equal((await fetch(`${base}/staff/session`, { headers: { Cookie: cookie } })).status, 401);
  } finally {
    await new Promise(resolve => persistentServer.close(resolve));
    await database.close();
  }
});
