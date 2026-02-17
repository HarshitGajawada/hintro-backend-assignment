// PostgreSQL — RidePool Repository (with optimistic locking)

import {
    RidePool,
    RidePoolStatus,
    RouteStop,
} from '../domain/models';
import { IRidePoolRepository } from './interfaces';
import { query, withTransaction } from '../database/connection';
import { ConcurrencyError } from '../domain/errors';

function rowToRidePool(row: any): RidePool {
    return {
        id: row.id,
        cabId: row.cab_id,
        status: row.status as RidePoolStatus,
        passengers: [],
        route: (row.route || []) as RouteStop[],
        totalDistance: row.total_distance,
        estimatedTime: row.estimated_time,
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export class RidePoolRepository implements IRidePoolRepository {
    async create(pool: RidePool): Promise<RidePool> {
        return withTransaction(async (client) => {
            const { rows } = await client.query(
                `INSERT INTO ride_pools
             (id, cab_id, status, total_distance, estimated_time, route, version)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)
           RETURNING *`,
                [
                    pool.id, pool.cabId, pool.status,
                    pool.totalDistance, pool.estimatedTime,
                    JSON.stringify(pool.route), pool.version,
                ],
            );

            for (const pid of pool.passengers) {
                await client.query(
                    'INSERT INTO ride_pool_passengers (ride_pool_id, passenger_id) VALUES ($1, $2)',
                    [pool.id, pid],
                );
            }

            const rp = rowToRidePool(rows[0]);
            rp.passengers = [...pool.passengers];
            return rp;
        });
    }

    async findById(id: string): Promise<RidePool | null> {
        const rows = await query('SELECT * FROM ride_pools WHERE id = $1', [id]);
        if (!rows.length) return null;
        const rp = rowToRidePool(rows[0]);
        rp.passengers = await this.getPassengerIds(id);
        return rp;
    }

    async findByStatus(status: RidePoolStatus): Promise<RidePool[]> {
        const rows = await query(
            'SELECT * FROM ride_pools WHERE status = $1 ORDER BY created_at',
            [status],
        );
        const pools = rows.map(rowToRidePool);
        for (const pool of pools) {
            pool.passengers = await this.getPassengerIds(pool.id);
        }
        return pools;
    }

    /**
     * Update status with **optimistic locking** — only succeeds if the
     * version in the DB matches the expected version.
     * This prevents lost-update race conditions.
     */
    async updateStatus(
        id: string,
        status: RidePoolStatus,
        version: number,
    ): Promise<RidePool | null> {
        const rows = await query(
            `UPDATE ride_pools
       SET status = $1, version = version + 1, updated_at = NOW()
       WHERE id = $2 AND version = $3
       RETURNING *`,
            [status, id, version],
        );
        if (!rows.length) {
            throw new ConcurrencyError('RidePool', id);
        }
        const rp = rowToRidePool(rows[0]);
        rp.passengers = await this.getPassengerIds(id);
        return rp;
    }

    async addPassenger(poolId: string, passengerId: string): Promise<void> {
        await query(
            'INSERT INTO ride_pool_passengers (ride_pool_id, passenger_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [poolId, passengerId],
        );
    }

    async removePassenger(poolId: string, passengerId: string): Promise<void> {
        await query(
            'DELETE FROM ride_pool_passengers WHERE ride_pool_id = $1 AND passenger_id = $2',
            [poolId, passengerId],
        );
    }

    async getPassengerIds(poolId: string): Promise<string[]> {
        const rows = await query(
            'SELECT passenger_id FROM ride_pool_passengers WHERE ride_pool_id = $1',
            [poolId],
        );
        return rows.map((r: any) => r.passenger_id);
    }

    async updateRoute(pool: RidePool): Promise<RidePool | null> {
        const rows = await query(
            `UPDATE ride_pools
       SET route = $1::jsonb, total_distance = $2, estimated_time = $3,
           version = version + 1, updated_at = NOW()
       WHERE id = $4 AND version = $5
       RETURNING *`,
            [
                JSON.stringify(pool.route),
                pool.totalDistance,
                pool.estimatedTime,
                pool.id,
                pool.version,
            ],
        );
        if (!rows.length) {
            throw new ConcurrencyError('RidePool', pool.id);
        }
        const rp = rowToRidePool(rows[0]);
        rp.passengers = await this.getPassengerIds(pool.id);
        return rp;
    }
}
