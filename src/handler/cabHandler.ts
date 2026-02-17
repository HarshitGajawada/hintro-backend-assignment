// Cab HTTP Handler

import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { CabRepository } from '../repository/CabRepository';
import { CabStatus } from '../domain/models';

const router = Router();
const cabRepo = new CabRepository();

const validateCab = [
    body('licensePlate').isString().trim().notEmpty().withMessage('License plate required'),
    body('driverName').isString().trim().notEmpty().withMessage('Driver name required'),
    body('seatCapacity').isInt({ min: 1, max: 8 }).withMessage('Seat capacity must be 1-8'),
    body('luggageCapacity').isInt({ min: 1, max: 30 }).withMessage('Luggage capacity must be 1-30'),
    body('currentLat').isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
    body('currentLng').isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
];

/**
 * POST /api/v1/cabs
 * Register a new cab
 */
router.post('/', validateCab, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({ errors: errors.array() });
            return;
        }

        const cab = await cabRepo.create(req.body);
        res.status(201).json(cab);
    } catch (err) {
        next(err);
    }
});

/**
 * GET /api/v1/cabs
 * List available cabs
 */
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
    try {
        const cabs = await cabRepo.findAvailable();
        res.json(cabs);
    } catch (err) {
        next(err);
    }
});

/**
 * GET /api/v1/cabs/:id
 * Get cab by ID
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const cab = await cabRepo.findById(req.params.id);
        if (!cab) {
            res.status(404).json({ error: 'Cab not found' });
            return;
        }
        res.json(cab);
    } catch (err) {
        next(err);
    }
});

/**
 * PATCH /api/v1/cabs/:id/status
 * Update cab status
 */
router.patch('/:id/status', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { status } = req.body;
        if (!Object.values(CabStatus).includes(status)) {
            res.status(400).json({ error: `Invalid status. Must be one of: ${Object.values(CabStatus).join(', ')}` });
            return;
        }

        const cab = await cabRepo.updateStatus(req.params.id, status);
        if (!cab) {
            res.status(404).json({ error: 'Cab not found' });
            return;
        }
        res.json(cab);
    } catch (err) {
        next(err);
    }
});

export default router;
