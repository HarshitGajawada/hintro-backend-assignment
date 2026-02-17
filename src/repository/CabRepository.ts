// PostgreSQL — Cab Repository

import { v4 as uuid } from 'uuid';
import { Cab, CabStatus } from '../domain/models';
import { ICabRepository, CreateCabDTO } from './interfaces';
import { query } from '../database/connection';

function rowToCab(row: any): Cab {
    return {
        id: row.id,
        licensePlate: row.license_plate,
        driverName: row.driver_name,
        seatCapacity: row.seat_capacity,
        luggageCapacity: row.luggage_capacity,
        currentLocation: { lat: row.current_lat, lng: row.current_lng },
        status: row.status as CabStatus,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export class CabRepository implements ICabRepository {
    async create(dto: CreateCabDTO): Promise<Cab> {
        const id = uuid();
        const rows = await query(
            `INSERT INTO cabs
         (id, license_plate, driver_name, seat_capacity, luggage_capacity,
          current_lat, current_lng, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'AVAILABLE')
       RETURNING *`,
            [
                id, dto.licensePlate, dto.driverName,
                dto.seatCapacity, dto.luggageCapacity,
                dto.currentLat, dto.currentLng,
            ],
        );
        return rowToCab(rows[0]);
    }

    async findById(id: string): Promise<Cab | null> {
        const rows = await query('SELECT * FROM cabs WHERE id = $1', [id]);
        return rows.length ? rowToCab(rows[0]) : null;
    }

    async findAvailable(): Promise<Cab[]> {
        const rows = await query(
            "SELECT * FROM cabs WHERE status = 'AVAILABLE' ORDER BY created_at",
        );
        return rows.map(rowToCab);
    }

    async updateStatus(id: string, status: CabStatus): Promise<Cab | null> {
        const rows = await query(
            `UPDATE cabs SET status = $1, updated_at = NOW()
       WHERE id = $2 RETURNING *`,
            [status, id],
        );
        return rows.length ? rowToCab(rows[0]) : null;
    }

    async updateLocation(id: string, lat: number, lng: number): Promise<Cab | null> {
        const rows = await query(
            `UPDATE cabs SET current_lat = $1, current_lng = $2, updated_at = NOW()
       WHERE id = $3 RETURNING *`,
            [lat, lng, id],
        );
        return rows.length ? rowToCab(rows[0]) : null;
    }

    async countByStatus(status: CabStatus): Promise<number> {
        const rows = await query(
            'SELECT COUNT(*)::int AS cnt FROM cabs WHERE status = $1',
            [status],
        );
        return rows[0].cnt;
    }
}
