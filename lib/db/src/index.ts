import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

const { Pool } = pg;

let pool: pg.Pool | null = null;
let db: any = null;

function buildConnectionConfig(connectionString: string): pg.PoolConfig {
  const isNeon =
    connectionString.includes('neon.tech') ||
    connectionString.includes('sslmode=require') ||
    process.env.NODE_ENV === 'production';

  return {
    connectionString,
    max: 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 8_000,
    ssl: isNeon ? { rejectUnauthorized: false } : undefined,
  };
}

function createNoOpDb() {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: any) => d?.data ?? {},
    update: async (d: any) => d?.data ?? {},
    delete: async () => ({}),
  };
  return new Proxy(
    {},
    {
      get: (_, prop) =>
        prop === 'query'
          ? new Proxy({}, { get: () => noOp })
          : async () => [],
    },
  );
}

const connectionUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '';

try {
  if (connectionUrl.trim().length > 10) {
    pool = new Pool(buildConnectionConfig(connectionUrl.trim()));
    pool.on('error', (err) => {
      console.warn('[NeonDB] Idle pool error:', err.message);
    });
    db = drizzle(pool, { schema });
  } else {
    db = createNoOpDb();
  }
} catch (err) {
  console.warn('[NeonDB] Connection initialization fallback:', err);
  pool = null;
  db = createNoOpDb();
}

export function isDatabaseConfigured(): boolean {
  return Boolean(pool);
}

export { pool, db };
export * from './schema';
