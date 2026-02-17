// Database Connection — PostgreSQL Pool

import { Pool, PoolClient } from 'pg';
import { config } from '../config';

let pool: Pool | null = null;

export function getPool(): Pool {
    if (!pool) {
        pool = new Pool({
            host: config.db.host,
            port: config.db.port,
            database: config.db.name,
            user: config.db.user,
            password: config.db.password,
            max: config.db.maxConnections,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
        });

        pool.on('error', (err) => {
            console.error('Unexpected PostgreSQL pool error:', err);
        });
    }
    return pool;
}

/** Run a query against the pool */
export async function query<T = any>(
    text: string,
    params?: any[],
): Promise<T[]> {
    const result = await getPool().query(text, params);
    return result.rows as T[];
}

/** Get a client for transactions */
export async function getClient(): Promise<PoolClient> {
    return getPool().connect();
}

/** Execute within a transaction */
export async function withTransaction<T>(
    fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
    const client = await getClient();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

/** Run migration file */
export async function runMigrations(): Promise<void> {
    const fs = await import('fs');
    const path = await import('path');
    const migrationPath = path.join(__dirname, '../../migrations/001_initial_schema.sql');
    const sql = fs.readFileSync(migrationPath, 'utf-8');
    await getPool().query(sql);
    console.log('✅  Database migrations applied');
}

/** Close the pool gracefully */
export async function closePool(): Promise<void> {
    if (pool) {
        await pool.end();
        pool = null;
    }
}
