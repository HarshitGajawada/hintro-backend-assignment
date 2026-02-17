// Booking HTTP Handler

import { Router, Request, Response, NextFunction } from 'express';
import { BookingService } from '../service/BookingService';
import { BookingRepository } from '../repository/BookingRepository';

const router = Router();
const bookingRepo = new BookingRepository();
const bookingService = new BookingService(bookingRepo);

/**
 * GET /api/v1/bookings/:passengerId
 * Get all bookings for a passenger
 */
router.get('/:passengerId', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const bookings = await bookingService.getPassengerBookings(req.params.passengerId);
        res.json(bookings);
    } catch (err) {
        next(err);
    }
});

export default router;
