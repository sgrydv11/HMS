export const catalogueSchema = [
  'ALTER TABLE categories ALTER COLUMN name TYPE varchar(100)',
  'CREATE UNIQUE INDEX IF NOT EXISTS categories_name_idx ON categories(lower(name))',
  'ALTER TABLE categories ADD COLUMN IF NOT EXISTS cover_image varchar(255)',
  'ALTER TABLE categories ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now()',
  `CREATE TABLE IF NOT EXISTS sub_categories (
    category varchar(80) REFERENCES categories(slug) ON DELETE CASCADE,
    slug varchar(80), name varchar(100) NOT NULL, cover_image varchar(255),
    created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (category, slug), UNIQUE (category, name)
  )`,
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS product_id integer GENERATED ALWAYS AS IDENTITY',
  'CREATE UNIQUE INDEX IF NOT EXISTS products_id_idx ON products(product_id)',
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS sub_category varchar(80)',
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS brand varchar(50)',
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS model_name varchar(150)',
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS sku varchar(50)',
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS serialized boolean NOT NULL DEFAULT false',
  "ALTER TABLE products ADD COLUMN IF NOT EXISTS specs jsonb NOT NULL DEFAULT '{}'::jsonb",
  'ALTER TABLE products ALTER COLUMN name TYPE varchar(150)',
  `INSERT INTO sub_categories (category, slug, name)
    SELECT DISTINCT category, 'general', 'General' FROM products WHERE sub_category IS NULL ON CONFLICT DO NOTHING`,
  `UPDATE products SET sub_category = COALESCE(sub_category, 'general'), model_name = COALESCE(model_name, name),
    sku = COALESCE(sku, 'LEGACY-' || upper(md5(slug))) WHERE sub_category IS NULL OR model_name IS NULL OR sku IS NULL`,
  'ALTER TABLE products ALTER COLUMN sub_category SET NOT NULL',
  'ALTER TABLE products ALTER COLUMN model_name SET NOT NULL',
  'ALTER TABLE products ALTER COLUMN sku SET NOT NULL',
  'CREATE UNIQUE INDEX IF NOT EXISTS products_sku_idx ON products(upper(sku))',
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_sub_category_fkey'
      AND conrelid = 'products'::regclass) THEN
    ALTER TABLE products ADD CONSTRAINT products_sub_category_fkey FOREIGN KEY (category, sub_category)
      REFERENCES sub_categories(category, slug);
    END IF; END $$`,
  `CREATE TABLE IF NOT EXISTS product_gallery (
    gallery_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id integer NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    image_url varchar(255) NOT NULL, alt_text varchar(150), sort_order integer NOT NULL CHECK (sort_order >= 0),
    created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (product_id, sort_order)
  )`,
  `CREATE TABLE IF NOT EXISTS product_serials (
    serial_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id integer NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'IN_STOCK' CHECK (status IN ('IN_STOCK','SOLD','RETURNED','DEFECTIVE')),
    added_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS serial_identifiers (
    value varchar(100) PRIMARY KEY, serial_id integer NOT NULL REFERENCES product_serials(serial_id) ON DELETE CASCADE,
    slot smallint NOT NULL CHECK (slot IN (1,2)), UNIQUE (serial_id, slot)
  )`,
  'CREATE INDEX IF NOT EXISTS product_serials_stock_idx ON product_serials(product_id, status)',
  'CREATE TABLE IF NOT EXISTS catalogue_seeds (name text PRIMARY KEY)',
];
