// PostgreSQL — Passenger Repository

import { v4 as uuid } from 'uuid';
import {
    Passenger,
    PassengerStatus,
    LuggageSize,
} from '../domain/models';
import {
    IPassengerRepository,
    CreatePassengerDTO,
} from './interfaces';
import { query } from '../database/connection';

function rowToPassenger(row: any): Passenger {
    return {
        id: row.id,
        name: row.name,
        phone: row.phone,
        pickup: { lat: row.pickup_lat, lng: row.pickup_lng },
        destination: { lat: row.dest_lat, lng: row.dest_lng },
        luggageCount: row.luggage_count,
        luggageSize: row.luggage_size as LuggageSize,
        maxDetourPercent: row.max_detour_pct,
        status: row.status as PassengerStatus,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export class PassengerRepository implements IPassengerRepository {
    async create(dto: CreatePassengerDTO): Promise<Passenger> {
        const id = uuid();
        const rows = await query(
            `INSERT INTO passengers
         (id, name, phone, pickup_lat, pickup_lng, dest_lat, dest_lng,
          luggage_count, luggage_size, max_detour_pct, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'WAITING')
       RETURNING *`,
            [
                id, dto.name, dto.phone,
                dto.pickupLat, dto.pickupLng,
                dto.destLat, dto.destLng,
                dto.luggageCount, dto.luggageSize,
                dto.maxDetourPercent,
            ],
        );
        return rowToPassenger(rows[0]);
    }

    async findById(id: string): Promise<Passenger | null> {
        const rows = await query('SELECT * FROM passengers WHERE id = $1', [id]);
        return rows.length ? rowToPassenger(rows[0]) : null;
    }

    async findByStatus(status: PassengerStatus): Promise<Passenger[]> {
        const rows = await query(
            'SELECT * FROM passengers WHERE status = $1 ORDER BY created_at',
            [status],
        );
        return rows.map(rowToPassenger);
    }

    async updateStatus(id: string, status: PassengerStatus): Promise<Passenger | null> {
        const rows = await query(
            `UPDATE passengers SET status = $1, updated_at = NOW()
       WHERE id = $2 RETURNING *`,
            [status, id],
        );
        return rows.length ? rowToPassenger(rows[0]) : null;
    }

    async countByStatus(status: PassengerStatus): Promise<number> {
        const rows = await query(
            'SELECT COUNT(*)::int AS cnt FROM passengers WHERE status = $1',
            [status],
        );
        return rows[0].cnt;
    }
}
