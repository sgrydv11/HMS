import { mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { catalogueSchema } from './catalogue-schema.js';
import { createOrderRequest, orderSchema } from './checkout.js';
import { offerSchema } from './offers.js';

const schema = [
  `CREATE TABLE IF NOT EXISTS categories (
    slug varchar(80) PRIMARY KEY, name varchar(80) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    slug varchar(80) PRIMARY KEY, category varchar(80) NOT NULL REFERENCES categories(slug),
    name varchar(120) NOT NULL, description varchar(2000) NOT NULL,
    price integer NOT NULL CHECK (price BETWEEN 1 AND 100000000),
    stock integer NOT NULL CHECK (stock BETWEEN 0 AND 100000),
    minimum integer NOT NULL CHECK (minimum BETWEEN 1 AND 100000),
    active boolean NOT NULL, image text, created_at timestamptz NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS products_category_idx ON products(category)',
  `CREATE TABLE IF NOT EXISTS staff (
    email varchar(254) PRIMARY KEY, password_hash text NOT NULL, active boolean NOT NULL DEFAULT true,
    role text NOT NULL CHECK (role IN ('super_admin', 'manager', 'catalogue_staff', 'order_staff'))
  )`,
  `CREATE TABLE IF NOT EXISTS staff_sessions (
    token_hash char(64) PRIMARY KEY, staff_email varchar(254) NOT NULL REFERENCES staff(email) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS staff_sessions_expiry_idx ON staff_sessions(expires_at)',
  'CREATE TABLE IF NOT EXISTS catalogue_schema_versions (version integer PRIMARY KEY)',
];

const productColumns = 'slug, category, sub_category, name, description, price, stock, minimum, active, image, brand, model_name, sku, serialized, specs';
const productValues = product => [product.slug, product.category, product.subcategory ?? 'general', product.name,
  product.description, product.price, product.serialized ? 0 : product.stock, product.minimum, product.active, product.image ?? null,
  product.brand ?? null, product.modelName ?? product.name, product.sku ?? ('LEGACY-' + createHash('md5').update(product.slug).digest('hex').toUpperCase()),
  product.serialized ?? false, JSON.stringify(product.specs ?? {})];
const productInsert = `INSERT INTO products (${productColumns})
  VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`;
const productFields = `p.product_id AS id, p.slug, p.category, p.sub_category AS subcategory, p.name, p.description,
  CASE WHEN p.serialized THEN (SELECT count(*)::int FROM product_serials WHERE product_id = p.product_id AND status = 'IN_STOCK') ELSE p.stock END AS stock,
  p.minimum, p.active, p.image, p.brand, p.model_name AS "modelName", p.sku, p.serialized, p.specs`;
const productProjection = `${productFields}, p.price`;
const liveOffer = `o.active AND o.starts_at <= now() AND o.ends_at > now() AND o.price < p.price`;
const storefrontProjection = `${productFields}, p.price AS "originalPrice",
  COALESCE((SELECT min(o.price) FROM product_offers o WHERE o.product_id = p.product_id AND ${liveOffer}), p.price) AS price`;
const offerFields = `o.id, p.slug AS "productSlug", p.name AS "productName", o.collection, o.title, o.price,
  o.starts_at AS "startsAt", o.ends_at AS "endsAt", o.active`;
const offerValues = offer => [offer.productSlug, offer.collection, offer.title, offer.price, offer.startsAt, offer.endsAt, offer.active];
const insertOffer = `INSERT INTO product_offers (product_id,collection,title,price,starts_at,ends_at,active)
  SELECT p.product_id,$2,$3,$4,$5,$6,$7 FROM products p WHERE p.slug=$1 AND (NOT $7::boolean OR p.price>$4) RETURNING id`;
const galleryProjection = `COALESCE((SELECT jsonb_agg(jsonb_build_object('image', image_url, 'alt', alt_text) ORDER BY sort_order)
  FROM product_gallery WHERE product_id = p.product_id), '[]'::jsonb) AS gallery`;
const serialProjection = `s.serial_id AS id, s.status, s.added_at AS "addedAt", first.value AS "primary", second.value AS secondary
  FROM product_serials s JOIN serial_identifiers first ON first.serial_id = s.serial_id AND first.slot = 1
  LEFT JOIN serial_identifiers second ON second.serial_id = s.serial_id AND second.slot = 2`;

async function replaceGallery(run, id, gallery) {
  if (!gallery) return;
  await run('DELETE FROM product_gallery WHERE product_id = $1', [id]);
  for (const [position, photo] of gallery.entries()) {
    await run('INSERT INTO product_gallery (product_id, image_url, alt_text, sort_order) VALUES ($1,$2,$3,$4)', [id, photo.image, photo.alt, position]);
  }
}

async function insertSerial(run, productId, serial) {
  const { rows: [row] } = await run('INSERT INTO product_serials (product_id, status) VALUES ($1,$2) RETURNING serial_id', [productId, serial.status]);
  await run('INSERT INTO serial_identifiers (value, serial_id, slot) VALUES ($1,$2,1)', [serial.primary, row.serial_id]);
  if (serial.secondary) await run('INSERT INTO serial_identifiers (value, serial_id, slot) VALUES ($1,$2,2)', [serial.secondary, row.serial_id]);
  return row.serial_id;
}

export async function connectDatabase({ url, dataDir } = {}) {
  if (dataDir) await mkdir(dirname(dataDir), { recursive: true });
  const driver = url ? new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000 }) : new PGlite(dataDir);
  if (url) driver.on('error', error => console.error('PostgreSQL connection lost:', error.code ?? error.name));
  const query = driver.query.bind(driver);
  const close = () => url ? driver.end() : driver.close();
  const one = async (sql, args) => (await query(sql, args)).rows[0];

  async function transaction(action) {
    if (!url) return driver.transaction(client => action(client.query.bind(client)));
    const client = await driver.connect();
    try {
      await client.query('BEGIN');
      const result = await action(client.query.bind(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  try {
    await transaction(async run => {
      if (url) await run("SELECT pg_advisory_xact_lock(25413, 53178)");
      for (const statement of schema) await run(statement);
      const migration = await run('INSERT INTO catalogue_schema_versions VALUES (1) ON CONFLICT DO NOTHING RETURNING version');
      if (migration.rows.length) for (const statement of catalogueSchema) await run(statement);
      const ordersMigration = await run('INSERT INTO catalogue_schema_versions VALUES (2) ON CONFLICT DO NOTHING RETURNING version');
      if (ordersMigration.rows.length) await run(orderSchema);
      const offersMigration = await run('INSERT INTO catalogue_schema_versions VALUES (3) ON CONFLICT DO NOTHING RETURNING version');
      if (offersMigration.rows.length) for (const statement of offerSchema) await run(statement);
      const brandingMigration = await run('INSERT INTO catalogue_schema_versions VALUES (4) ON CONFLICT DO NOTHING RETURNING version');
      if (brandingMigration.rows.length) await run("UPDATE products SET brand = 'Hidayah Demo' WHERE brand = 'Hiday Demo' AND sku LIKE 'HMS-DEMO-%'");
    });
  } catch (error) {
    await close();
    throw error;
  }

  return {
    close,
    query,
    placeOrder(input) {
      return transaction(run => createOrderRequest(run, input, async (queryProducts, slugs) => (await queryProducts(
        `SELECT ${storefrontProjection} FROM products p WHERE active AND slug = ANY($1::text[])`, [slugs],
      )).rows));
    },
    async orderRequests() {
      const { rows } = await query(`SELECT reference, customer, items, subtotal, status, created_at AS "createdAt"
        FROM guest_order_requests ORDER BY created_at DESC, reference LIMIT 100`);
      return rows.map(row => ({ ...row, subtotal: Number(row.subtotal) }));
    },
    async offers({ publicOnly = false } = {}) {
      if (!publicOnly) return (await query(`SELECT ${offerFields} FROM product_offers o JOIN products p USING (product_id) ORDER BY o.id DESC`)).rows;
      return (await query(`SELECT featured.* FROM (
        SELECT o.id, o.collection, o.title, o.ends_at AS "endsAt", to_jsonb(item) AS product,
          row_number() OVER (PARTITION BY o.collection, o.product_id ORDER BY o.price, o.id) AS rank
        FROM product_offers o JOIN products p USING (product_id)
        CROSS JOIN LATERAL (SELECT ${storefrontProjection}) item
        WHERE p.active AND item.stock >= item.minimum AND ${liveOffer}
      ) featured WHERE rank = 1 ORDER BY "endsAt", id`)).rows;
    },
    saveOffer(offer, id) {
      if (id === undefined) return one(insertOffer, offerValues(offer));
      return one(`UPDATE product_offers o SET product_id=p.product_id, collection=$2, title=$3, price=$4, starts_at=$5, ends_at=$6, active=$7
        FROM products p WHERE o.id=$8 AND p.slug=$1 AND (NOT $7::boolean OR p.price>$4) RETURNING o.id`, [...offerValues(offer), id]);
    },
    async categories() {
      return (await query('SELECT slug, name, cover_image AS "coverImage" FROM categories ORDER BY name, slug')).rows;
    },
    addCategory({ slug, name, coverImage }) {
      return one('INSERT INTO categories (slug, name, cover_image) VALUES ($1,$2,$3) RETURNING slug, name, cover_image AS "coverImage"', [slug, name, coverImage ?? null]);
    },
    async subcategories() {
      return (await query('SELECT category, slug, name, cover_image AS "coverImage" FROM sub_categories ORDER BY name, slug')).rows;
    },
    addSubcategory({ category, slug, name, coverImage }) {
      return one('INSERT INTO sub_categories (category, slug, name, cover_image) VALUES ($1,$2,$3,$4) RETURNING category, slug, name, cover_image AS "coverImage"', [category, slug, name, coverImage ?? null]);
    },
    subcategoryExists(category, slug) {
      return one('SELECT slug FROM sub_categories WHERE category = $1 AND slug = $2', [category, slug]);
    },
    async products({ visible = true, category = '', subcategory = '', keyword = '', slugs = null } = {}) {
      return (await query(
        `SELECT ${visible ? storefrontProjection : productProjection + ', ' + galleryProjection} FROM products p
         WHERE (NOT $1::boolean OR active) AND ($2 = '' OR category = $2)
           AND ($3 = '' OR strpos(lower(concat_ws(' ', name, description, brand, model_name, sku)), $3) > 0)
           AND ($4::text[] IS NULL OR slug = ANY($4))
           AND ($5 = '' OR sub_category = $5)
         ORDER BY created_at, slug`,
        [visible, category, keyword, slugs, subcategory],
      )).rows;
    },
    product(slug) {
      return one(`SELECT ${storefrontProjection}, ${galleryProjection} FROM products p WHERE slug = $1 AND active`, [slug]);
    },
    addProduct(product) {
      return transaction(async run => {
        const { rows: [item] } = await run(`${productInsert} RETURNING product_id`, productValues(product));
        await replaceGallery(run, item.product_id, product.gallery);
        return (await run(`SELECT ${productProjection}, ${galleryProjection} FROM products p WHERE product_id = $1`, [item.product_id])).rows[0];
      });
    },
    updateProduct(original, product) {
      return transaction(async run => {
        const { rows: [item] } = await run(`SELECT product_id FROM products WHERE slug = $1 FOR UPDATE`, [original]);
        if (!item) return undefined;
        if (!product.serialized && (await run('SELECT 1 FROM product_serials WHERE product_id = $1 LIMIT 1', [item.product_id])).rows.length) {
          throw Object.assign(new Error('This product has serial inventory.'), { code: 'HMS_SERIALIZED' });
        }
        await run(`UPDATE products SET slug=$1, category=$2, sub_category=$3, name=$4, description=$5, price=$6,
          stock=$7, minimum=$8, active=$9, image=$10, brand=$11, model_name=$12, sku=$13, serialized=$14, specs=$15 WHERE product_id=$16`,
          [...productValues(product), item.product_id]);
        await replaceGallery(run, item.product_id, product.gallery);
        return (await run(`SELECT ${productProjection}, ${galleryProjection} FROM products p WHERE product_id = $1`, [item.product_id])).rows[0];
      });
    },
    async serials(slug) {
      return (await query(`SELECT ${serialProjection} JOIN products p USING (product_id) WHERE p.slug = $1 ORDER BY s.serial_id`, [slug])).rows;
    },
    addSerial(slug, serial) {
      return transaction(async run => {
        const { rows: [item] } = await run('SELECT product_id, serialized FROM products WHERE slug = $1 FOR UPDATE', [slug]);
        if (!item) return undefined;
        if (!item.serialized) throw Object.assign(new Error('Product does not track serials.'), { code: 'HMS_SERIALIZED' });
        const id = await insertSerial(run, item.product_id, serial);
        return (await run(`SELECT ${serialProjection} WHERE s.serial_id = $1`, [id])).rows[0];
      });
    },
    setSerialStatus(slug, id, status) {
      return one(`UPDATE product_serials s SET status = $3 FROM products p
        WHERE s.product_id = p.product_id AND p.slug = $1 AND s.serial_id = $2 RETURNING s.serial_id AS id, s.status`, [slug, id, status]);
    },
    staffByEmail(email) {
      return one('SELECT email, password_hash AS "passwordHash", role, active FROM staff WHERE email = $1', [email]);
    },
    authenticatedStaff(tokenHash) {
      return one(`SELECT s.email, s.role FROM staff_sessions t JOIN staff s ON t.staff_email = s.email
        WHERE t.token_hash = $1 AND t.expires_at > now() AND s.active`, [tokenHash]);
    },
    createSession({ tokenHash, email, expiresAt, previous }) {
      return transaction(async run => {
        await run('DELETE FROM staff_sessions WHERE expires_at <= now() OR token_hash = $1', [previous]);
        await run('INSERT INTO staff_sessions (token_hash, staff_email, expires_at) VALUES ($1, $2, $3)', [tokenHash, email, expiresAt.toISOString()]);
      });
    },
    revokeSession(tokenHash) {
      return query('DELETE FROM staff_sessions WHERE token_hash = $1', [tokenHash]);
    },
    seed({ key, replaceCovers = false, categories = [], subcategories = [], products = [], offers = [], staff }) {
      return transaction(async run => {
        if (key && !(await run('INSERT INTO catalogue_seeds VALUES ($1) ON CONFLICT DO NOTHING RETURNING name', [key])).rows.length) return;
        const categorySlugs = new Map();
        for (const { slug, name, coverImage } of categories) {
          await run('INSERT INTO categories (slug, name, cover_image) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [slug, name, coverImage ?? null]);
          if (replaceCovers) {
            const { rows: [matched] } = await run(`UPDATE categories SET cover_image = $3 WHERE slug = (
              SELECT slug FROM categories WHERE slug = $1 OR lower(name) = lower($2)
              ORDER BY (slug = $1) DESC LIMIT 1) RETURNING slug`, [slug, name, coverImage ?? null]);
            categorySlugs.set(slug, matched.slug);
          } else if (coverImage) {
            await run('UPDATE categories SET cover_image = $2 WHERE slug = $1 AND cover_image IS NULL', [slug, coverImage]);
          }
        }
        for (const { category, slug, name, coverImage } of subcategories) {
          const parent = categorySlugs.get(category) ?? category;
          await run('INSERT INTO sub_categories (category, slug, name, cover_image) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [parent, slug, name, coverImage ?? null]);
          if (replaceCovers) await run(`UPDATE sub_categories SET cover_image = $4 WHERE category = $1 AND slug = (
            SELECT slug FROM sub_categories WHERE category = $1 AND (slug = $2 OR name = $3)
            ORDER BY (slug = $2) DESC LIMIT 1)`, [parent, slug, name, coverImage ?? null]);
        }
        for (const product of products) {
          if (!product.subcategory) await run("INSERT INTO sub_categories (category, slug, name) VALUES ($1, 'general', 'General') ON CONFLICT DO NOTHING", [product.category]);
          const { rows: [item] } = await run(`${productInsert} ON CONFLICT DO NOTHING RETURNING product_id`, productValues(product));
          if (!item) continue;
          await replaceGallery(run, item.product_id, product.gallery);
          for (const serial of product.serials ?? []) await insertSerial(run, item.product_id, serial);
        }
        for (const offer of offers) await run(insertOffer, offerValues(offer));
        if (staff) {
          await run('INSERT INTO staff (email, password_hash, role) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING',
            [staff.email, staff.passwordHash, staff.role]);
        }
      });
    },
  };
}
