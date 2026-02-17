// Ride HTTP Handler

import { Router, Request, Response, NextFunction } from 'express';
import { body, query as queryValidator, validationResult } from 'express-validator';
import { RideService } from '../service/RideService';
import { CancellationService } from '../service/CancellationService';
import { BookingService } from '../service/BookingService';
import { PassengerRepository } from '../repository/PassengerRepository';
import { CabRepository } from '../repository/CabRepository';
import { RidePoolRepository } from '../repository/RidePoolRepository';
import { BookingRepository } from '../repository/BookingRepository';
import { LuggageSize } from '../domain/models';

const router = Router();

// Wire up dependencies
const passengerRepo = new PassengerRepository();
const cabRepo = new CabRepository();
const ridePoolRepo = new RidePoolRepository();
const bookingRepo = new BookingRepository();
const bookingService = new BookingService(bookingRepo);
const rideService = new RideService(passengerRepo, cabRepo, ridePoolRepo, bookingService);
const cancellationService = new CancellationService(passengerRepo, cabRepo, ridePoolRepo, bookingRepo);

/**
 * POST /api/v1/rides/request
 * Request a ride — triggers pool formation
 */
router.post(
    '/request',
    [body('passengerId').isUUID().withMessage('Valid passenger ID required')],
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                res.status(400).json({ errors: errors.array() });
                return;
            }

            const pool = await rideService.requestRide(req.body.passengerId);
            res.status(201).json(pool);
        } catch (err) {
            next(err);
        }
    },
);

/**
 * GET /api/v1/rides/:id
 * Get ride pool details
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const pool = await rideService.getRidePool(req.params.id);
        res.json(pool);
    } catch (err) {
        next(err);
    }
});

/**
 * POST /api/v1/rides/:id/cancel
 * Cancel a passenger's ride from a pool
 */
router.post(
    '/:id/cancel',
    [body('passengerId').isUUID().withMessage('Valid passenger ID required')],
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                res.status(400).json({ errors: errors.array() });
                return;
            }

            await cancellationService.cancelRide(
                req.params.id,
                req.body.passengerId,
                req.body.reason || 'Passenger requested cancellation',
            );
            res.json({ message: 'Ride cancelled successfully' });
        } catch (err) {
            next(err);
        }
    },
);

/**
 * POST /api/v1/rides/:id/complete
 * Mark a ride as completed
 */
router.post('/:id/complete', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const pool = await rideService.completeRide(req.params.id);
        res.json(pool);
    } catch (err) {
        next(err);
    }
});

/**
 * GET /api/v1/rides/fare/estimate
 * Get fare estimate
 */
router.get('/fare/estimate', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const {
            pickupLat, pickupLng,
            destLat, destLng,
            luggageCount, luggageSize,
            poolSize,
        } = req.query;

        const fare = await rideService.getFareEstimate(
            parseFloat(pickupLat as string),
            parseFloat(pickupLng as string),
            parseFloat(destLat as string),
            parseFloat(destLng as string),
            parseInt(luggageCount as string || '1', 10),
            (luggageSize as LuggageSize) || LuggageSize.MEDIUM,
            parseInt(poolSize as string || '2', 10),
        );

        res.json(fare);
    } catch (err) {
        next(err);
    }
});

export default router;
