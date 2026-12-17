import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function buildPoolConfig(): PoolConfig {
  const connectionString =
    process.env['DATABASE_URL']?.trim() || process.env['POSTGRES_URL']?.trim();

  const maxConnections = process.env['VERCEL'] ? 3 : 10;

  if (connectionString) {
    const isLocalOrDisabled =
      connectionString.includes('sslmode=disable') ||
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');

    return {
      connectionString,
      ssl: isLocalOrDisabled ? false : { rejectUnauthorized: false },
      max: maxConnections,
      connectionTimeoutMillis: 15000,
    };
  }

  return {
    host: process.env['SQL_HOST'],
    port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : 5432,
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    ssl: process.env['SQL_SSL'] === 'true' ? { rejectUnauthorized: false } : false,
    max: maxConnections,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
export { pool };
