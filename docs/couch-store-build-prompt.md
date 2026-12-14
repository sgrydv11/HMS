# Complete build prompt for a couch storefront

Build a working, mobile-first e-commerce website for **[STORE_NAME]**, a couch and sofa retailer. Use the Hidayah Mobile Shop project as the functional reference. Build a furniture-specific catalogue and visual identity with the same storefront, staff administration, promotions, wishlist, cart, and guest order-request flow. Use a separate project and database for the furniture store. Set the initial locale to India and display prices in INR. Keep store identity, currency, contact details, delivery settings, and policies configurable. Where a value is unavailable, use an explicitly labeled demo value or leave it configurable.

## Source and workflow references

| Reference | How to use it |
| --- | --- |
| [Tailstore preview](https://preview.themewagon.com/tailstore/) | Reference for the dark navigation, promo banners, catalogue filters and cards, product detail, cart, checkout, and responsive layouts. |
| [ThemeWagon Tailstore](https://themewagon.com/themes/tailstore/) · [ThemeWagon GitHub listing](https://github.com/themewagon/tailstore) · [official v1.0.0 ZIP](https://download.themewagon.com/tailstore-v1.0.0.zip) | Use the supplied Tailstore files when available under `docs/template`. The official ZIP is the verified source used in the Hidayah build. Port the markup to Angular components, bundle the styles and Swiper locally, and retain the template's licence notice. |
| [Prompt Skill repository](https://github.com/sgrydv11/prompt-skill) · [pinned maker-checker skill](https://github.com/sgrydv11/prompt-skill/blob/2a406c94e269336e3790ea87b81809ac97adaea8/maker-checker/.agents/skills/maker-checker-loop/SKILL.md) | Use the maker-checker workflow for scoped implementation and verification. Read the applicable repository instructions, identify reusable modules, build each slice, compare the diff against the acceptance criteria, and record failed or pending checks. Adapt the sample checks to this project. |
| Hidayah Mobile Shop source, when supplied | Use `README.md` and `docs/implementation-plan.md` for context. Inspect `web/src/storefront.ts`, `product-carousel.ts`, `offers-admin.ts`, `checkout.ts`, `store.ts`, `toasts.ts`, and `admin.ts` for UX and state patterns. Inspect `api/app.js`, `database.js`, `checkout.js`, `offers.js`, and `app.test.js` for pricing, persistence, and staff permissions. |

Use **Node.js 22, Angular 21, TypeScript, Tailwind CSS 4, Swiper 11, Express 5, PostgreSQL, and Zod** as the starting stack. Use `pg` with an external PostgreSQL server and PGlite for a self-contained local demo. Keep npm scripts for development, build, seed, test, and start. Use original or owner-approved sofa photography, a distinct store logo, and a neutral default product image.

## Furniture catalogue

Model **category → subcategory → product → purchasable variant**. Seed the following starting taxonomy, and let staff extend it in the admin.

| Category | Example subcategories |
| --- | --- |
| Straight sofas | Loveseats and 2-seaters, 3-seaters, 4-seaters |
| Sectionals | Left-facing L-shaped, right-facing L-shaped, U-shaped, curved |
| Modular couches | Modular sets, individual modules, chaises and corner modules |
| Sofa beds | Click-clack and futon, pull-out sleeper, sectional sleeper |
| Recliner sofas | Manual recliner, power recliner, reclining sectional |
| Lounge seating | Chaise lounges, daybeds, deep-seat couches |
| Outdoor couches | Outdoor loveseat, outdoor sectional, weather-resistant sofa |

Store product-level name, slug, brand, description, category and subcategory, cover, ordered gallery with alt text, specifications, material and care instructions, optional warranty information, and publication status. Standard furniture fields include seating capacity, overall width/depth/height, upholstery, frame and cushion materials, configuration, assembly requirements, and packaged dimensions when available. Use consistent units and display the units beside the values. Define left/right orientation in the UI so shoppers can choose correctly.

Support variants for fabric or colour, size, seating configuration, and chaise orientation where applicable. Each sellable variant has a unique SKU, price in integer paise, availability and quantity, and optional variant-specific images, dimensions, lead time, and minimum quantity. A simple product has one default variant. Use SKU-level stock for couches and reserve made-to-order availability for explicitly configured products with a lead time. Replace electronics-specific IMEI tracking with SKU-level inventory and optional supplier or batch references. Use database constraints for valid category assignments and unique SKUs. Preserve existing product links and order snapshots when an item changes.

Seed **10 clearly labeled demo products per subcategory** in demo mode with sensible couch names, synthetic prices and stock, and varied specifications. Include enough in-stock, out-of-stock, and multi-variant examples to exercise the main flows. Demo products may have no images and should show the store's fallback image. Seed sample offers only in demo mode. Make seeds and schema migrations repeatable without duplicate records or overwriting staff edits. Keep production demo data disabled by default.

## Customer storefront

- **Home.** Build the brand header, search, cart and wishlist counts, a main promotional banner, category tiles, and a **Featured couches** carousel. Put **Today’s offers** and **This week’s offers** in separate swipeable homepage carousels. Use rounded Hidayah-style cards with image, product name, price and a link to the relevant product or promoted variant. Show multiple cards and a partial next card on wider screens. Provide arrows, pagination dots, keyboard access, and reduced-motion support.
- **Responsive navigation.** In the mobile menu show **Home**, **All products**, and **Login**. Connect Login to the existing staff sign-in behavior for parity and label the destination clearly. Keep search, wishlist, and cart available from the header. Enable browsing and guest checkout without an account.
- **Catalogue.** Provide a searchable product grid with category and subcategory navigation, sorting by name and price, stock filtering, and 24 items per page. Add useful furniture filters for seating capacity, material, orientation, size, and price where data exists. Use URL-backed filters where practical and show helpful loading, empty, and error states. Show a default image if a cover is missing or fails to load.
- **Product details.** Show ordered cover and gallery media, selected variant, dimensions, configuration, fabric/colour, regular and active offer prices, minimum quantity, stock, lead time when configured, and descriptive specifications. Selecting a variant updates the SKU, imagery, price and availability before add-to-cart. Disable invalid combinations. Keep the product card and detail view linked to the correct variant when displaying a variant-specific offer.
- **Wishlist.** Save items in the browser, make the wishlist accessible from cards and product detail, and provide a wishlist page with remove and add-to-cart actions. Keep saved variant identity when a variant was chosen. Handle hidden or unavailable products safely. Show a top-right, dismissible toast for wishlist additions and removals, cart additions and removals, quantity changes, and checkout success or errors. Keep notifications clear of navigation and form controls.
- **Cart and checkout.** Persist cart items by variant in the browser and return totals calculated by the server. Revalidate product visibility, price, availability, and minimum quantity. Keep price and quantity errors actionable. Provide a real checkout page from the cart with an order summary and guest contact/delivery forms. Capture country/region or PIN code as appropriate, and allow optional delivery or assembly access notes such as floor, lift access, and staircase clearance.
- **Guest order requests.** Match the implemented Hidayah flow. Save a pending-review request in PostgreSQL with a distinct public reference, customer details, immutable item/variant snapshots, quantities, and the validated subtotal. Use an idempotency key so retrying the same submission returns the same reference. If pricing or availability changes, require the guest to review the updated cart. Clear submitted items only after successful persistence. Show the reference and explain that staff will confirm stock, delivery, and payment details. Use configured and owner-approved delivery/assembly pricing when available. Never report that payment was collected without a verified payment integration.

## Staff administration

- Provide staff login, session restoration, logout, and role-based access enforced by Express. Super Admin and Manager can manage catalogue, offers and order requests. Catalogue Staff can manage products and offers. Order Staff can review order requests. Public visitors cannot read delivery addresses or other checkout details.
- Provide clear **Add category**, **Add subcategory**, and **Add product** actions. From a category card, let staff add a subcategory with the parent selected. From a subcategory, let them add a product with the hierarchy preselected. Suggest an editable slug. Allow staff to maintain covers, gallery order, product details, variants, stock, and published or hidden status. Use archive or hide when a record has order history.
- Provide a **Homepage offers** editor. Staff can add or edit an offer title, target product or variant, promotional price, **Today’s offers** or **This week’s offers** placement, start and end date, and draft or published state. Require an offer price below the regular price and an end after the start. Use the configured store timezone for scheduling and store timestamps consistently. Show scheduled, published, unavailable and expired statuses. The public homepage shows only currently published offers on eligible, available items. When offers overlap for a variant, apply its lowest valid price consistently on product pages, in the cart, and at checkout.
- Provide a staff **Order requests** view for recent requests with customer contact, delivery notes, exact variants, quantities, price snapshots and references. Make it clear which requests await review. Keep admin data and guest checkout details out of public APIs. Include useful feedback on validation errors and successful saves.

## Technical deliverables

1. Angular storefront and staff application, Express API, PostgreSQL migrations, `.env.example`, repeatable seed data, lockfile, and setup and deployment instructions.
2. Versioned REST endpoints for health, catalogue, product details, public offers, cart quote, checkout, staff sessions, staff catalogue and offer writes, and order requests. Include a concise API table and sample payloads in the README.
3. Server-side validation, parameterized queries, distinct staff roles, secure HTTP-only session cookies over HTTPS in production, password hashing, login and checkout rate limits, and transaction-backed writes. Avoid logging credentials and personal delivery details. Configure a production PostgreSQL connection and keep secrets outside source control.
4. A responsive production build with working CSS under the deployed Content Security Policy, locally bundled assets, image fallbacks, keyboard-accessible controls, accessible status messages, readable URLs, and appropriate page titles and descriptions.
5. Local demo instructions and production prerequisites. Document environment settings for PostgreSQL, demo mode, staff bootstrap, currency, timezone, asset storage, and the delivery and payment policies the owner must supply. Keep live payments, customer accounts, and guest tracking as separate integrations unless specifically commissioned. The parity checkout is the working guest order-request flow.

## Acceptance checks

- Start from a clean database, run the seed twice, and confirm it adds the catalogue, variants, and sample offers exactly once. An independent developer can install, seed, test, build, and run from the README.
- On phone and desktop, verify the home carousels, pagination dots and links, mobile menu, category filters, shop pagination, product gallery, variant selection, and fallback images in the production preview.
- As allowed staff, add a category, its subcategory, a couch with variants, and an offer. Publish, edit and pause the offer. Confirm active windows and the correct variant price on the homepage, product detail, cart and checkout. Future, hidden, expired, and unavailable offers stay out of the public feed.
- Add and remove a variant from the wishlist and cart, update quantity, reload the page, and check persistence and top-right toasts. Verify different variants of one product remain distinct cart lines.
- Submit a guest request with valid delivery details. Verify the customer receives a reference, an authorized staff user sees the stored request and exact purchase snapshot, and retrying the same submission does not create a second request. Reject stale prices, invalid quantities, and unavailable variants.
- Verify unauthenticated users and the wrong staff roles cannot read or modify protected data. Run backend integration tests and the production build, then exercise the main flows in the browser. Report what was implemented, what was verified, any assumptions, and remaining dependencies.
