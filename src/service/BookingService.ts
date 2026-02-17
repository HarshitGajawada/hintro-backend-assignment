// Booking Service

import {
    Booking,
    BookingStatus,
} from '../domain/models';
import { NotFoundError } from '../domain/errors';
import { IBookingRepository, CreateBookingDTO } from '../repository/interfaces';

export class BookingService {
    constructor(private bookingRepo: IBookingRepository) { }

    async createBooking(
        passengerId: string,
        ridePoolId: string,
        fare: number,
    ): Promise<Booking> {
        return this.bookingRepo.create({ passengerId, ridePoolId, fare });
    }

    async getBooking(id: string): Promise<Booking> {
        const booking = await this.bookingRepo.findById(id);
        if (!booking) throw new NotFoundError('Booking', id);
        return booking;
    }

    async getPassengerBookings(passengerId: string): Promise<Booking[]> {
        return this.bookingRepo.findByPassengerId(passengerId);
    }

    async cancelBooking(id: string): Promise<Booking> {
        const booking = await this.bookingRepo.findById(id);
        if (!booking) throw new NotFoundError('Booking', id);

        const updated = await this.bookingRepo.updateStatus(id, BookingStatus.CANCELLED);
        return updated!;
    }

    async completeBookingsForPool(ridePoolId: string): Promise<void> {
        const bookings = await this.bookingRepo.findByRidePoolId(ridePoolId);
        for (const booking of bookings) {
            if (booking.status === BookingStatus.CONFIRMED) {
                await this.bookingRepo.updateStatus(booking.id, BookingStatus.COMPLETED);
            }
        }
    }
}
