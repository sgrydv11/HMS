import { z } from 'zod';
import { slugInput } from './catalogue.js';

export const offerInput = z.object({
  collection: z.enum(['today', 'week']),
  productSlug: slugInput,
  title: z.string().trim().min(2).max(100),
  price: z.number().int().min(1).max(100_000_000),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  active: z.boolean(),
}).refine(offer => Date.parse(offer.startsAt) < Date.parse(offer.endsAt), {
  message: 'The end must be after the start.', path: ['endsAt'],
});

export const offerSchema = [
  `CREATE TABLE product_offers (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id integer NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    collection text NOT NULL CHECK (collection IN ('today', 'week')),
    title varchar(100) NOT NULL, price integer NOT NULL CHECK (price > 0),
    starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    active boolean NOT NULL DEFAULT false
  )`,
  'CREATE INDEX product_offers_active_idx ON product_offers (product_id, starts_at, ends_at) WHERE active',
];

const demoListings = [
  ['today', 'usb-c-wall-charger', 'Charging offer', 24900],
  ['today', 'wireless-earbuds', 'Wireless audio offer', 54900],
  ['today', 'clear-mobile-case', 'Phone case offer', 11900],
  ['week', 'portable-speaker', 'Portable audio offer', 74900],
  ['week', 'boAt-airdopes-141-anc', 'Earbuds offer', 119900],
  ['week', 'anker-nano-45w-usb-c-charger', 'Fast charger offer', 219900],
];

export function demoOffers(now = new Date()) {
  const today = new Date(now);
  today.setUTCHours(18, 30, 0, 0); // Midnight in India.
  if (today <= now) today.setUTCDate(today.getUTCDate() + 1);
  const week = new Date(today);
  week.setUTCDate(week.getUTCDate() + 6);
  return demoListings.map(([collection, productSlug, title, price]) => ({
    collection, productSlug: productSlug.toLowerCase(), title, price,
    startsAt: now.toISOString(), endsAt: (collection === 'today' ? today : week).toISOString(), active: true,
  }));
}
