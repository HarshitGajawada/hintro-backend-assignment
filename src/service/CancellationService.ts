// Cancellation service — mutex-locked pool modifications with event propagation

import {
    PassengerStatus,
    RidePoolStatus,
    CabStatus,
    BookingStatus,
} from '../domain/models';
import {
    NotFoundError,
    CancellationError,
} from '../domain/errors';
import {
    IPassengerRepository,
    ICabRepository,
    IRidePoolRepository,
    IBookingRepository,
} from '../repository/interfaces';
import { poolLockManager } from '../concurrency/PoolLockManager';
import { cancellationManager } from '../concurrency/CancellationManager';

export class CancellationService {
    constructor(
        private passengerRepo: IPassengerRepository,
        private cabRepo: ICabRepository,
        private ridePoolRepo: IRidePoolRepository,
        private bookingRepo: IBookingRepository,
    ) { }

    /**
     * Cancel a passenger's ride from a pool.
     * Thread-safe via per-pool mutex locking.
     */
    async cancelRide(
        ridePoolId: string,
        passengerId: string,
        reason: string = 'Passenger requested cancellation',
    ): Promise<void> {
        // Acquire exclusive lock on this pool
        const release = await poolLockManager.acquire(ridePoolId);

        try {
            const pool = await this.ridePoolRepo.findById(ridePoolId);
            if (!pool) throw new NotFoundError('RidePool', ridePoolId);

            if (
                pool.status === RidePoolStatus.COMPLETED ||
                pool.status === RidePoolStatus.CANCELLED
            ) {
                throw new CancellationError(
                    `Cannot cancel ride pool in ${pool.status} status`,
                );
            }

            if (!pool.passengers.includes(passengerId)) {
                throw new CancellationError(
                    `Passenger ${passengerId} is not in ride pool ${ridePoolId}`,
                );
            }

            // 1. Remove passenger from pool
            await this.ridePoolRepo.removePassenger(ridePoolId, passengerId);

            // 2. Update passenger status
            await this.passengerRepo.updateStatus(passengerId, PassengerStatus.CANCELLED);

            // 3. Cancel the passenger's booking
            const bookings = await this.bookingRepo.findByPassengerId(passengerId);
            const activeBooking = bookings.find(
                (b) => b.ridePoolId === ridePoolId && b.status === BookingStatus.CONFIRMED,
            );
            if (activeBooking) {
                await this.bookingRepo.updateStatus(activeBooking.id, BookingStatus.CANCELLED);
            }

            // 4. Check remaining passengers
            const remainingPassengers = pool.passengers.filter((id) => id !== passengerId);

            if (remainingPassengers.length === 0) {
                // Cancel entire pool and free the cab
                await this.ridePoolRepo.updateStatus(
                    ridePoolId,
                    RidePoolStatus.CANCELLED,
                    pool.version,
                );
                if (pool.cabId) {
                    await this.cabRepo.updateStatus(pool.cabId, CabStatus.AVAILABLE);
                }

                cancellationManager.emitPoolUpdate({
                    ridePoolId,
                    type: 'POOL_CANCELLED',
                    data: { reason: 'All passengers cancelled' },
                    timestamp: new Date(),
                });
            } else {
                // Update pool route (remove cancelled passenger's stops)
                const updatedRoute = pool.route.filter(
                    (stop) => stop.passengerId !== passengerId,
                );
                pool.route = updatedRoute;
                await this.ridePoolRepo.updateRoute(pool);

                cancellationManager.emitPoolUpdate({
                    ridePoolId,
                    type: 'PASSENGER_REMOVED',
                    data: { passengerId, remainingCount: remainingPassengers.length },
                    timestamp: new Date(),
                });
            }

            // 5. Emit cancellation event
            cancellationManager.emitCancellation({
                passengerId,
                ridePoolId,
                reason,
                timestamp: new Date(),
            });
        } finally {
            release(); // Always release the lock
        }
    }
}
