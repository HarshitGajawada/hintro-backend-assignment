// PostgreSQL — Booking Repository

import { v4 as uuid } from 'uuid';
import {
    Booking,
    BookingStatus,
    PaymentStatus,
} from '../domain/models';
import { IBookingRepository, CreateBookingDTO } from './interfaces';
import { query } from '../database/connection';

function rowToBooking(row: any): Booking {
    return {
        id: row.id,
        passengerId: row.passenger_id,
        ridePoolId: row.ride_pool_id,
        fare: row.fare,
        status: row.status as BookingStatus,
        paymentStatus: row.payment_status as PaymentStatus,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export class BookingRepository implements IBookingRepository {
    async create(dto: CreateBookingDTO): Promise<Booking> {
        const id = uuid();
        const rows = await query(
            `INSERT INTO bookings
         (id, passenger_id, ride_pool_id, fare, status, payment_status)
       VALUES ($1,$2,$3,$4,'CONFIRMED','PENDING')
       RETURNING *`,
            [id, dto.passengerId, dto.ridePoolId, dto.fare],
        );
        return rowToBooking(rows[0]);
    }

    async findById(id: string): Promise<Booking | null> {
        const rows = await query('SELECT * FROM bookings WHERE id = $1', [id]);
        return rows.length ? rowToBooking(rows[0]) : null;
    }

    async findByPassengerId(passengerId: string): Promise<Booking[]> {
        const rows = await query(
            'SELECT * FROM bookings WHERE passenger_id = $1 ORDER BY created_at DESC',
            [passengerId],
        );
        return rows.map(rowToBooking);
    }

    async findByRidePoolId(ridePoolId: string): Promise<Booking[]> {
        const rows = await query(
            'SELECT * FROM bookings WHERE ride_pool_id = $1 ORDER BY created_at',
            [ridePoolId],
        );
        return rows.map(rowToBooking);
    }

    async updateStatus(id: string, status: BookingStatus): Promise<Booking | null> {
        const paymentStatus =
            status === BookingStatus.CANCELLED ? PaymentStatus.REFUNDED : undefined;

        let sql = `UPDATE bookings SET status = $1, updated_at = NOW()`;
        const params: any[] = [status];

        if (paymentStatus) {
            sql += `, payment_status = $${params.length + 1}`;
            params.push(paymentStatus);
        }

        sql += ` WHERE id = $${params.length + 1} RETURNING *`;
        params.push(id);

        const rows = await query(sql, params);
        return rows.length ? rowToBooking(rows[0]) : null;
    }
}
