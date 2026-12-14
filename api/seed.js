import { z } from 'zod';
import { categories, demoProducts } from './catalogue.js';
import { connectDatabase } from './database.js';
import { databaseConfig } from './database-config.js';
import { hashPassword } from './credentials.js';
import { electronicsSample } from './electronics-sample.js';
import { expandedCatalogue } from './expanded-catalogue.js';
import { seedDemoCatalogueProducts } from './demo-catalogue-products.js';
import { demoOffers } from './offers.js';

const { HMS_ADMIN_EMAIL: adminEmail, HMS_ADMIN_PASSWORD: password } = process.env;
if (Boolean(adminEmail) !== Boolean(password)) throw new Error('Set both initial admin values together.');

const email = adminEmail?.trim().toLowerCase();
if (email && (!z.email().safeParse(email).success || password.length < 14 || password.length > 128)) {
  throw new Error('Provide a valid admin email and a password of 14 to 128 characters.');
}

const config = databaseConfig();
const database = await connectDatabase(config);
try {
  await database.seed({
    categories: config.demo ? categories : [],
    products: config.demo ? demoProducts : [],
    staff: email ? { email, passwordHash: await hashPassword(password), role: 'super_admin' } : undefined,
  });
  if (config.demo) await database.seed(electronicsSample);
  await database.seed(expandedCatalogue);
  if (config.demo) {
    await seedDemoCatalogueProducts(database);
    await database.seed({ key: 'homepage-offers-v1', offers: demoOffers() });
  }
  console.log('Seed completed. Existing catalogue and staff records were preserved.');
} finally {
  await database.close();
}
