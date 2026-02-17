// EventEmitter-based cancellation propagation

import { EventEmitter } from 'events';

export interface CancellationEvent {
    passengerId: string;
    ridePoolId: string;
    reason: string;
    timestamp: Date;
}

export interface PoolUpdateEvent {
    ridePoolId: string;
    type: 'PASSENGER_REMOVED' | 'ROUTE_UPDATED' | 'FARE_UPDATED' | 'POOL_CANCELLED';
    data: any;
    timestamp: Date;
}

class CancellationManager extends EventEmitter {
    constructor() {
        super();
        this.setMaxListeners(1000); // support many concurrent pools
    }

    /** Emit a cancellation event */
    emitCancellation(event: CancellationEvent): void {
        this.emit('cancellation', event);
        this.emit(`cancellation:${event.ridePoolId}`, event);
    }

    /** Emit a pool update event */
    emitPoolUpdate(event: PoolUpdateEvent): void {
        this.emit('pool:update', event);
        this.emit(`pool:update:${event.ridePoolId}`, event);
    }

    /** Subscribe to cancellations for a specific pool */
    onPoolCancellation(
        ridePoolId: string,
        handler: (event: CancellationEvent) => void,
    ): void {
        this.on(`cancellation:${ridePoolId}`, handler);
    }

    /** Subscribe to updates for a specific pool */
    onPoolUpdate(
        ridePoolId: string,
        handler: (event: PoolUpdateEvent) => void,
    ): void {
        this.on(`pool:update:${ridePoolId}`, handler);
    }

    /** Unsubscribe from pool events (cleanup) */
    removePoolListeners(ridePoolId: string): void {
        this.removeAllListeners(`cancellation:${ridePoolId}`);
        this.removeAllListeners(`pool:update:${ridePoolId}`);
    }
}

// Singleton instance
export const cancellationManager = new CancellationManager();
