# Hidayah Mobile Shop implementation plan

## Readiness

The Angular and Express foundation is implemented. Local development starts with embedded PostgreSQL and sample catalogue data. Configure an external PostgreSQL server for production or shared staging.

Use Angular and Tailwind for the storefront, a separate Angular admin layout, and a versioned Express REST API backed by PostgreSQL. Use PostgreSQL transactions for order, inventory and payment records. Keep store currency configurable, with INR and India as the initial settings. [Angular compatibility](https://angular.dev/reference/versions)

Use the supplied Tailstore files under `docs/template` for the home, catalogue, product, cart and planned checkout layouts. The Angular storefront uses the supplied Tailwind theme, custom CSS and selected assets. Interactive behavior uses Angular and Swiper. Keep Hidayah catalogue photos and preserve the template licence notice. [Tailstore preview](https://preview.themewagon.com/tailstore/) · [ThemeWagon source page](https://themewagon.com/themes/tailstore/)

## Working method

Use the requested `maker-checker-loop` skill to plan each phase, implement a scoped change, and verify the diff against acceptance criteria. Review commit `2a406c94e269336e3790ea87b81809ac97adaea8` as the reference for the workflow. Adapt its shared API response and verification patterns to HMS. The repository's health endpoint, scanner rules, and gate settings belong to its sample application. Start with the HMS build, lint, unit, and integration commands as the project's repeatable checks. [Maker-checker skill](https://github.com/sgrydv11/prompt-skill/blob/2a406c94e269336e3790ea87b81809ac97adaea8/maker-checker/.agents/skills/maker-checker-loop/SKILL.md)

## Build sequence

| Phase | Deliverable | Verification |
| --- | --- | --- |
| 1. Foundation | Angular/Tailwind storefront shell and admin shell, Express API, database configuration, repeatable seed, environment examples, admin roles and audit foundation | Both apps start, database is reachable, and protected APIs enforce staff permissions |
| 2. Catalogue and offers | Product and variant CRUD, images, editable categories, search and filters, product detail, offers, editable pages and banners, and Instagram caption and WhatsApp link sharing | Staff can publish an offer that appears during its configured window and expires automatically |
| 3. Wholesale and guest checkout | Server-priced cart, minimum quantities, tiers, optional wholesale price lists, coupons, shipping and tax configuration, stock reservations, and immutable order snapshots | A new visitor can reach payment without signing in. Stale prices, invalid quantities, and concurrent attempts to buy the last item are handled correctly |
| 4. Payments and order services | Razorpay and Stripe test integrations, verified webhooks, order confirmation, verified guest tracking, policy-driven return, replacement and cancellation requests, fulfilment and refunds | Test successful, pending, failed and abandoned payments, duplicate and out-of-order events, late payment after reservation expiry, and partial refunds. Guest order actions require verified access |
| 5. Accounts and operations | Optional customer accounts, linked guest orders, order history, saved addresses, referrals and cashback ledger, rewards redemption and reversals, inventory history, payment views, reports and CSV exports | A verified guest order can link once. Returns and refunds affect rewards correctly. Staff permissions apply to personal data, exports, and refunds |
| 6. Launch preparation | Responsive and accessibility checks, SEO and social metadata, setup and seed instructions, API reference, deployment, backup and restore procedures | A developer can run the seeded store from the README. A staging checkout and refund reconcile correctly with the configured provider |

## Decisions that affect the build

- Make guest checkout and guest order services independent of customer accounts. Use a random public order reference and verified checkout contact. Prefer a rate-limited, short-lived OTP or magic link. The proposed provider-free fallback is a high-entropy per-order access secret issued at confirmation, with only its hash stored. Define the recovery procedure before using that fallback in production.
- Store money in integer minor units and calculate prices server-side. Before completing checkout, define the precedence of customer price lists, quantity tiers, offers, and coupons. Define the reservation expiry and what happens if payment arrives after stock has been released.
- Make order, payment, fulfilment, return and refund states explicit. Deduplicate checkout requests and gateway events. Reconcile the expected amount, currency, gateway reference and verified payment state before confirming payment. [Razorpay security checklist](https://security.razorpay.com/security/checklist/) · [Stripe webhook documentation](https://docs.stripe.com/webhooks)
- Collect the owner-approved shipping, tax, cancellation, replacement, and return rules before live fulfilment. Development uses explicitly marked test settings and a seeded catalogue. Configure loyalty eligibility and reversal rules before enabling rewards in production.

## What remains before launch

- Obtain the real catalogue, photos, brand assets, shop contact details, policies, shipping coverage and rates, and owner-approved tax and wholesale settings.
- Configure a production verification and notification channel or approve the guest access fallback and its recovery process. Verify delivery when using a messaging provider.
- Obtain gateway test credentials for end-to-end sandbox verification and active merchant credentials for live payments. Use Razorpay as the first India integration. Keep Stripe available as a configurable gateway. New Stripe accounts in India are invitation-only. [Stripe India availability](https://support.stripe.com/questions/moving-to-invite-only-in-india)
- Configure production hosting, domain, PostgreSQL, image storage, backups, and webhook endpoints. Run a staging purchase, tracking verification and refund before enabling live checkout.
