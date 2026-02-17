// Passenger HTTP Handler

import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { PassengerRepository } from '../repository/PassengerRepository';
import { PassengerStatus } from '../domain/models';

const router = Router();
const passengerRepo = new PassengerRepository();

// Validation middleware
const validatePassenger = [
    body('name').isString().trim().notEmpty().withMessage('Name is required'),
    body('phone').isString().trim().notEmpty().withMessage('Phone is required'),
    body('pickupLat').isFloat({ min: -90, max: 90 }).withMessage('Invalid pickup latitude'),
    body('pickupLng').isFloat({ min: -180, max: 180 }).withMessage('Invalid pickup longitude'),
    body('destLat').isFloat({ min: -90, max: 90 }).withMessage('Invalid destination latitude'),
    body('destLng').isFloat({ min: -180, max: 180 }).withMessage('Invalid destination longitude'),
    body('luggageCount').isInt({ min: 0, max: 10 }).withMessage('Luggage count must be 0-10'),
    body('luggageSize').isIn(['SMALL', 'MEDIUM', 'LARGE']).withMessage('Invalid luggage size'),
    body('maxDetourPercent').isFloat({ min: 0, max: 100 }).withMessage('Detour must be 0-100%'),
];

/**
 * POST /api/v1/passengers
 * Register a new passenger
 */
router.post('/', validatePassenger, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }

        const passenger = await passengerRepo.create(req.body);
        res.status(201).json(passenger);
    } catch (err) {
        next(err);
    }
});

/**
 * GET /api/v1/passengers?status=WAITING
 * List passengers, optionally filtered by status
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const status = req.query.status as PassengerStatus | undefined;
        if (status) {
            const passengers = await passengerRepo.findByStatus(status);
            res.json(passengers);
        } else {
            const passengers = await passengerRepo.findByStatus(PassengerStatus.WAITING);
            res.json(passengers);
        }
    } catch (err) {
        next(err);
    }
});

/**
 * GET /api/v1/passengers/:id
 * Get passenger by ID
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const passenger = await passengerRepo.findById(req.params.id);
        if (!passenger) {
            res.status(404).json({ error: 'Passenger not found' });
            return;
        }
        res.json(passenger);
    } catch (err) {
        next(err);
    }
});

export default router;
