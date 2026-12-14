import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { connectDatabase } from './database.js';
import { databaseConfig } from './database-config.js';
import { categories, demoProducts } from './catalogue.js';
import { electronicsSample } from './electronics-sample.js';
import { expandedCatalogue } from './expanded-catalogue.js';
import { seedDemoCatalogueProducts } from './demo-catalogue-products.js';
import { demoOffers } from './offers.js';

const config = databaseConfig();
const database = await connectDatabase(config);
const port = Number(process.env.PORT ?? 3000);
const staticDir = fileURLToPath(new URL('../dist/hms/browser', import.meta.url));
if (config.demo) {
  if (!(await database.categories()).length) await database.seed({ categories, products: demoProducts });
  await database.seed(electronicsSample);
  await database.seed(expandedCatalogue);
  await seedDemoCatalogueProducts(database);
  await database.seed({ key: 'homepage-offers-v1', offers: demoOffers() });
}
const server = createApp({ database, ...config, staticDir }).listen(port, config.production ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Hidayah API listening on port ${port} with PostgreSQL${config.demo ? ' (demo catalogue)' : ''}.`);
});
server.on('error', async error => {
  console.error(error.message);
  await database.close();
  process.exitCode = 1;
});
function shutdown() { server.close(() => void database.close()); }
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
