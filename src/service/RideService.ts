// Ride service — orchestrates pooling, fare calculation, and ride lifecycle

import {
    Passenger,
    Cab,
    RidePool,
    PassengerStatus,
    CabStatus,
    RidePoolStatus,
    LuggageSize,
} from '../domain/models';
import { NotFoundError, CapacityError } from '../domain/errors';
import { IPassengerRepository, ICabRepository, IRidePoolRepository } from '../repository/interfaces';
import { formRidePools } from '../algorithm/pooling';
import { calculateFare, PricingInput } from '../algorithm/pricing';
import { haversineDistance, estimateTravelTime } from '../algorithm/routing';
import { poolLockManager } from '../concurrency/PoolLockManager';
import { BookingService } from './BookingService';
import { cacheGet, cacheSet, cacheInvalidate, getCurrentDemand } from '../database/redis';

export class RideService {
    constructor(
        private passengerRepo: IPassengerRepository,
        private cabRepo: ICabRepository,
        private ridePoolRepo: IRidePoolRepository,
        private bookingService: BookingService,
    ) { }

    /**
     * Request a ride for a passenger. Triggers pool formation
     * if enough passengers are waiting.
     */
    async requestRide(passengerId: string): Promise<RidePool> {
        const passenger = await this.passengerRepo.findById(passengerId);
        if (!passenger) throw new NotFoundError('Passenger', passengerId);

        if (passenger.status !== PassengerStatus.WAITING) {
            throw new CapacityError(`Passenger ${passengerId} is not in WAITING status`);
        }

        // Get all waiting passengers and available cabs
        const [waitingPassengers, availableCabs] = await Promise.all([
            this.passengerRepo.findByStatus(PassengerStatus.WAITING),
            this.cabRepo.findAvailable(),
        ]);

        if (availableCabs.length === 0) {
            throw new CapacityError('No cabs currently available. Please try again later.');
        }

        // Run the pooling algorithm
        const pools = formRidePools(waitingPassengers, availableCabs);

        // Find the pool that contains our passenger
        const targetPool = pools.find((p) => p.passengers.includes(passengerId));
        if (!targetPool) {
            throw new CapacityError('Unable to form a ride pool at this time.');
        }

        // Persist the pool
        const savedPool = await this.ridePoolRepo.create(targetPool);

        // Update passenger statuses and create bookings
        const demand = waitingPassengers.length;
        const supply = availableCabs.length;

        for (const pid of savedPool.passengers) {
            await this.passengerRepo.updateStatus(pid, PassengerStatus.MATCHED);

            const p = waitingPassengers.find((w) => w.id === pid)!;
            const directDist = haversineDistance(p.pickup, p.destination);

            const pricingInput: PricingInput = {
                distanceKm: directDist,
                estimatedMinutes: estimateTravelTime(directDist),
                poolSize: savedPool.passengers.length,
                luggageCount: p.luggageCount,
                luggageSize: p.luggageSize,
                currentDemand: demand,
                currentSupply: supply,
            };

            const fare = calculateFare(pricingInput);
            await this.bookingService.createBooking(pid, savedPool.id, fare.totalFare);
        }

        // Mark cab as in-ride
        if (savedPool.cabId) {
            await this.cabRepo.updateStatus(savedPool.cabId, CabStatus.IN_RIDE);
        }

        return savedPool;
    }

    /**
     * Get ride pool details by ID
     */
    async getRidePool(id: string): Promise<RidePool> {
        // Try cache first (hot path)
        const cached = await cacheGet<RidePool>(`pool:${id}`);
        if (cached) return cached;

        const pool = await this.ridePoolRepo.findById(id);
        if (!pool) throw new NotFoundError('RidePool', id);

        // Cache for 30 seconds
        await cacheSet(`pool:${id}`, pool, 30);
        return pool;
    }

    /**
     * Get fare estimate for a ride without creating a booking
     */
    async getFareEstimate(
        pickupLat: number,
        pickupLng: number,
        destLat: number,
        destLng: number,
        luggageCount: number,
        luggageSize: LuggageSize,
        poolSize: number = 2,
    ) {
        const directDist = haversineDistance(
            { lat: pickupLat, lng: pickupLng },
            { lat: destLat, lng: destLng },
        );

        // Use Redis demand counter for real-time surge pricing
        const redisDemand = await getCurrentDemand();
        const waitingCount = await this.passengerRepo.countByStatus(PassengerStatus.WAITING);
        const availableCount = await this.cabRepo.countByStatus(CabStatus.AVAILABLE);

        const input: PricingInput = {
            distanceKm: directDist,
            estimatedMinutes: estimateTravelTime(directDist),
            poolSize,
            luggageCount,
            luggageSize,
            currentDemand: Math.max(waitingCount, redisDemand, 1),
            currentSupply: Math.max(availableCount, 1),
        };

        return {
            ...calculateFare(input),
            distanceKm: parseFloat(directDist.toFixed(2)),
            estimatedMinutes: parseFloat(estimateTravelTime(directDist).toFixed(1)),
        };
    }

    /**
     * Complete a ride pool
     */
    async completeRide(ridePoolId: string): Promise<RidePool> {
        const release = await poolLockManager.acquire(ridePoolId);
        try {
            const pool = await this.ridePoolRepo.findById(ridePoolId);
            if (!pool) throw new NotFoundError('RidePool', ridePoolId);

            const updated = await this.ridePoolRepo.updateStatus(
                ridePoolId,
                RidePoolStatus.COMPLETED,
                pool.version,
            );

            // Update passenger and cab statuses
            for (const pid of pool.passengers) {
                await this.passengerRepo.updateStatus(pid, PassengerStatus.COMPLETED);
            }
            if (pool.cabId) {
                await this.cabRepo.updateStatus(pool.cabId, CabStatus.AVAILABLE);
            }

            // Complete all bookings
            await this.bookingService.completeBookingsForPool(ridePoolId);

            // Invalidate pool cache
            await cacheInvalidate(`pool:${ridePoolId}`);

            return updated!;
        } finally {
            release();
        }
    }

    /**
     * Get system metrics
     */
    async getMetrics() {
        // Metrics are hot data at 100 RPS — cache for 5 seconds
        const cached = await cacheGet<object>('metrics:system');
        if (cached) return cached;

        const [waitingPassengers, availableCabs, activePools] = await Promise.all([
            this.passengerRepo.countByStatus(PassengerStatus.WAITING),
            this.cabRepo.countByStatus(CabStatus.AVAILABLE),
            this.ridePoolRepo.findByStatus(RidePoolStatus.CONFIRMED),
        ]);

        const redisDemand = await getCurrentDemand();

        const metrics = {
            waitingPassengers,
            availableCabs,
            activePoolCount: activePools.length,
            activeLocks: poolLockManager.activeLockCount,
            currentDemand: redisDemand,
            timestamp: new Date().toISOString(),
        };

        await cacheSet('metrics:system', metrics, 5);
        return metrics;
    }
}
