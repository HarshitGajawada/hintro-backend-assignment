// Redis caching layer — caches hot data, tracks demand counters

import { createClient, RedisClientType } from 'redis';
import { config } from '../config';

let client: RedisClientType | null = null;

/**
 * Get or create the Redis client singleton.
 * Silently falls back if Redis is unavailable (non-critical path).
 */
export async function getRedisClient(): Promise<RedisClientType | null> {
    if (client) return client;

    try {
        client = createClient({
            socket: {
                host: config.redis.host,
                port: config.redis.port,
                reconnectStrategy: (retries) => {
                    if (retries > 3) return new Error('Redis max retries exceeded');
                    return Math.min(retries * 100, 3000);
                },
            },
        });

        client.on('error', (err) => {
            console.warn('[REDIS] Connection error:', err.message);
        });

        await client.connect();
        console.log('✅  Redis connected');
        return client;
    } catch (err) {
        console.warn('⚠️  Redis unavailable, caching disabled');
        client = null;
        return null;
    }
}

/**
 * Cache a JSON value with a TTL.
 */
export async function cacheSet(
    key: string,
    value: unknown,
    ttlSeconds: number = 10,
): Promise<void> {
    const redis = await getRedisClient();
    if (!redis) return;

    try {
        await redis.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch {
        // Non-critical — cache miss is acceptable
    }
}

/**
 * Get a cached JSON value. Returns null on miss or error.
 */
export async function cacheGet<T = unknown>(key: string): Promise<T | null> {
    const redis = await getRedisClient();
    if (!redis) return null;

    try {
        const data = await redis.get(key);
        return data ? (JSON.parse(data) as T) : null;
    } catch {
        return null;
    }
}

/**
 * Delete a cached key (e.g., on pool update/cancellation).
 */
export async function cacheInvalidate(key: string): Promise<void> {
    const redis = await getRedisClient();
    if (!redis) return;

    try {
        await redis.del(key);
    } catch {
        // Ignore
    }
}

/**
 * Increment a counter (useful for demand tracking / rate metrics).
 * Returns the new value.
 */
export async function cacheIncrement(
    key: string,
    ttlSeconds: number = 60,
): Promise<number> {
    const redis = await getRedisClient();
    if (!redis) return 0;

    try {
        const val = await redis.incr(key);
        if (val === 1) {
            await redis.expire(key, ttlSeconds);
        }
        return val;
    } catch {
        return 0;
    }
}

/**
 * Get current demand count (requests in the last window).
 */
export async function getCurrentDemand(): Promise<number> {
    const redis = await getRedisClient();
    if (!redis) return 0;

    try {
        const val = await redis.get('demand:current');
        return val ? parseInt(val, 10) : 0;
    } catch {
        return 0;
    }
}

/**
 * Close Redis connection gracefully.
 */
export async function closeRedis(): Promise<void> {
    if (client) {
        await client.quit();
        client = null;
    }
}
