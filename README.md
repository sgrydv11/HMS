# Hidayah Mobile Shop

Angular storefront using the supplied Tailstore template, with an Express API and PostgreSQL-backed catalogue and staff area. See the [implementation plan](docs/implementation-plan.md) for the release scope.

## Run locally

Use Node.js 22 and npm. In PowerShell, run these commands from the project root.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the storefront at [127.0.0.1:4200](http://127.0.0.1:4200). The API runs at `http://127.0.0.1:3000/api/v1`. By default it uses embedded PostgreSQL through PGlite and stores data under `.hms-data/postgres`. A new local demo database receives sample products and categories. The storefront supports a browser-local wishlist, a cart with server-calculated totals, and guest checkout for order requests. Demo images and pricing are illustrative.

Guest checkout stores pending requests in PostgreSQL and returns an order reference. Staff with order access can see the 100 most recent requests under **Order requests**. Requests capture item prices and quantities and leave inventory available until staff review. Delivery charges and payment are arranged separately after review.

## Electronics catalogue

Demo mode imports the supplied five electronics products, their categories and subcategories, gallery paths, specifications and sample serials once per database. Existing products remain available. Existing products without a subcategory are assigned to **General** under their original category. Put matching image files under `web/public/uploads` and rebuild to serve the supplied `/uploads/...` paths. Missing images show a fallback in the storefront.

Demo startup and `npm run seed` also apply the expanded list of eight categories and 51 subcategories once per database. The import updates the supplied cover paths and preserves existing product assignments.

In demo mode, the seed adds ten image-free demo listings per subcategory after importing the category list. These records use `HMS-DEMO-` SKUs and illustrative prices and stock. Repeated starts or seed runs preserve existing records and avoid duplicate imports.

In **Staff access → Homepage offers**, add or edit a product promotion, choose **Today’s offers** or **This week’s offers**, set a price below the regular price and choose the publication dates. Published offers appear during their scheduled dates while the product is available. When offers overlap, the lowest current price applies in the product list, cart and checkout. Demo mode seeds an initial set of offers once.

In **Staff access → Catalogue**, use **Add category**, **Add subcategory**, or **Add product**. You can also create a subcategory from its parent category card or add a product directly under an existing subcategory. URL slugs are suggested from the name and can be edited. Set the SKU, brand, model, cover, gallery and specifications on the product form. Add one gallery image per line in the form `local image path | alt text`. Enter specifications as a JSON object with text, numeric or boolean values. For serialized products, open **Serial inventory** from the product list to add units and change their status. Available stock counts only `IN_STOCK` units. IMEI and serial values are visible through staff routes only.

## Configure PostgreSQL and staff access

Copy `.env.example` to `.env`. Leave `DATABASE_URL` blank for embedded PostgreSQL or set it to a PostgreSQL connection URL. Set `DEMO_MODE=true` to populate a development catalogue. Set `HMS_ADMIN_EMAIL` and `HMS_ADMIN_PASSWORD` privately. Use a password of at least 14 characters. Stop the running local app before seeding the embedded database, then restart it.

```powershell
npm.cmd run seed
npm.cmd run dev
```

Open [the staff area](http://127.0.0.1:4200/admin) and sign in. The seed inserts missing records and preserves existing PostgreSQL records. Remove the initial password from `.env` after seeding. The staff area supports creating categories and creating, editing, publishing and hiding products. Catalogue Staff, Manager and Super Admin roles have catalogue access.

## Verify and serve a build

```powershell
npm.cmd test
npm.cmd run build
npm.cmd start
```

The integration test uses in-memory PostgreSQL by default. To exercise the PostgreSQL network driver, set `HMS_TEST_DATABASE_URL` to a fresh, dedicated test database before `npm.cmd test`. The test writes fixed fixtures to that database.

Express serves the built Angular app at [127.0.0.1:3000](http://127.0.0.1:3000) in local mode. Production mode requires `DATABASE_URL`, disabled demo mode and HTTPS for secure staff cookies. Live launch requires the remaining phases in the implementation plan.

## API in this milestone

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/health` | API health and catalogue mode |
| `GET /api/v1/catalogue` | Active products, categories and subcategories. Accepts `q`, `category` and `subcategory` |
| `GET /api/v1/products/:slug` | Active product details, ordered gallery and specifications |
| `GET /api/v1/offers` | Published, currently active homepage offers on available products |
| `POST /api/v1/cart/quote` | Accepts `[{ "slug": "wireless-earbuds", "quantity": 2 }]` and validates the cart against stored prices and stock |
| `POST /api/v1/checkout` | Accepts a request ID, cart, displayed subtotal and delivery details. Rechecks prices and availability and records a pending guest order request |
| `GET /api/v1/admin/order-requests` | Lists the latest 100 pending requests for staff with order access |
| `POST /api/v1/staff/login` | Accepts `email` and `password` and sets an HTTP-only session cookie |
| `GET /api/v1/staff/session` | Signed-in staff identity and role |
| `POST /api/v1/staff/logout` | Revokes the current session |
| `GET /api/v1/admin/products` | Catalogue administration data for permitted staff |
| `GET /api/v1/admin/offers` | Lists homepage offers for permitted staff |
| `POST /api/v1/admin/offers` | Creates a draft or published offer |
| `PUT /api/v1/admin/offers/:id` | Updates an offer, including its publication state |
| `POST /api/v1/admin/categories` | Creates a category for permitted staff |
| `POST /api/v1/admin/subcategories` | Creates a subcategory under an existing category |
| `POST /api/v1/admin/products` | Creates a product for permitted staff |
| `PUT /api/v1/admin/products/:slug` | Updates a product for permitted staff |
| `GET`, `POST /api/v1/admin/products/:slug/serials` | Lists or adds product serials for permitted staff |
| `PATCH /api/v1/admin/products/:slug/serials/:id` | Changes a product serial's stock status |

API prices are integer paise. Error responses use `{ "error": { "message": "…" } }`.

## Credits

The storefront uses the supplied Tailstore CSS and selected assets under `docs/template`. Angular handles the search, filters, menu and cart against the application API. Swiper is bundled locally for the home slider. Tailstore design and code are copyright © Maksim M and licensed under MIT according to the v1.0.0 package README. [ThemeWagon Tailstore](https://themewagon.com/themes/tailstore/)
