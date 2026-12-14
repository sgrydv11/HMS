import { resolve } from 'node:path';

export function databaseConfig(env = process.env) {
  const url = env.DATABASE_URL || undefined;
  const production = env.NODE_ENV === 'production';
  if (production && !url) throw new Error('Set DATABASE_URL to the PostgreSQL server before running in production.');
  const demo = env.DEMO_MODE === 'true' || (!production && !url && env.DEMO_MODE !== 'false');
  if (production && demo) throw new Error('Disable DEMO_MODE in production.');
  return { url, dataDir: url ? undefined : resolve(env.HMS_PG_DATA_DIR || '.hms-data/postgres'), demo, production };
}
