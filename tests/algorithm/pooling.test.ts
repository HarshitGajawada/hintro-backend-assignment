// ============================================================
// Unit Tests — Pooling Algorithm
// ============================================================

import { formRidePools } from '../../src/algorithm/pooling';
import {
    Passenger,
    Cab,
    PassengerStatus,
    CabStatus,
    LuggageSize,
} from '../../src/domain/models';

function makePassenger(overrides: Partial<Passenger> & { id: string }): Passenger {
    return {
        name: 'Test Passenger',
        phone: '+91-9876543210',
        pickup: { lat: 12.97, lng: 77.59 },
        destination: { lat: 13.20, lng: 77.71 },
        luggageCount: 1,
        luggageSize: LuggageSize.MEDIUM,
        maxDetourPercent: 20,
        status: PassengerStatus.WAITING,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...overrides,
    };
}

function makeCab(overrides: Partial<Cab> & { id: string }): Cab {
    return {
        licensePlate: 'KA-01-AB-1234',
        driverName: 'Test Driver',
        seatCapacity: 4,
        luggageCapacity: 12,
        currentLocation: { lat: 12.97, lng: 77.59 },
        status: CabStatus.AVAILABLE,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...overrides,
    };
}

describe('Pooling Algorithm', () => {
    describe('formRidePools', () => {
        it('should return empty array when no passengers', () => {
            const cabs = [makeCab({ id: 'cab-1' })];
            const result = formRidePools([], cabs);
            expect(result).toHaveLength(0);
        });

        it('should return empty array when no cabs', () => {
            const passengers = [makePassenger({ id: 'p-1' })];
            const result = formRidePools(passengers, []);
            expect(result).toHaveLength(0);
        });

        it('should create a solo pool for single passenger', () => {
            const passengers = [
                makePassenger({
                    id: 'p-1',
                    pickup: { lat: 12.97, lng: 77.59 },
                    destination: { lat: 13.20, lng: 77.71 },
                }),
            ];
            const cabs = [makeCab({ id: 'cab-1' })];

            const pools = formRidePools(passengers, cabs);
            expect(pools).toHaveLength(1);
            expect(pools[0].passengers).toContain('p-1');
            expect(pools[0].cabId).toBe('cab-1');
        });

        it('should group compatible passengers together', () => {
            // Two passengers going from airport area to city center
            const passengers = [
                makePassenger({
                    id: 'p-1',
                    pickup: { lat: 13.199, lng: 77.707 },      // Near airport
                    destination: { lat: 12.972, lng: 77.595 },  // MG Road
                    maxDetourPercent: 30,
                }),
                makePassenger({
                    id: 'p-2',
                    pickup: { lat: 13.195, lng: 77.710 },      // Near airport
                    destination: { lat: 12.935, lng: 77.625 },  // Koramangala (same direction)
                    maxDetourPercent: 30,
                }),
            ];
            const cabs = [makeCab({ id: 'cab-1' })];

            const pools = formRidePools(passengers, cabs);
            expect(pools).toHaveLength(1);
            expect(pools[0].passengers).toHaveLength(2);
            expect(pools[0].passengers).toContain('p-1');
            expect(pools[0].passengers).toContain('p-2');
        });

        it('should not group passengers going in opposite directions', () => {
            const passengers = [
                makePassenger({
                    id: 'p-1',
                    pickup: { lat: 13.199, lng: 77.707 },       // Airport
                    destination: { lat: 12.972, lng: 77.595 },   // South (MG Road)
                    maxDetourPercent: 10,                          // Low tolerance
                }),
                makePassenger({
                    id: 'p-2',
                    pickup: { lat: 13.199, lng: 77.707 },       // Airport
                    destination: { lat: 13.500, lng: 78.200 },   // North-East (far away)
                    maxDetourPercent: 10,
                }),
            ];
            const cabs = [makeCab({ id: 'cab-1' }), makeCab({ id: 'cab-2' })];

            const pools = formRidePools(passengers, cabs);
            // Should create 2 separate pools
            expect(pools).toHaveLength(2);
        });

        it('should respect seat capacity', () => {
            const passengers = Array.from({ length: 6 }, (_, i) =>
                makePassenger({
                    id: `p-${i}`,
                    pickup: { lat: 13.199 + i * 0.001, lng: 77.707 },
                    destination: { lat: 12.972, lng: 77.595 },
                    maxDetourPercent: 50,
                }),
            );
            const cabs = [
                makeCab({ id: 'cab-1', seatCapacity: 4 }),
                makeCab({ id: 'cab-2', seatCapacity: 4 }),
            ];

            const pools = formRidePools(passengers, cabs);
            // No pool should exceed 4 passengers
            for (const pool of pools) {
                expect(pool.passengers.length).toBeLessThanOrEqual(4);
            }
        });

        it('should respect luggage capacity', () => {
            const passengers = [
                makePassenger({
                    id: 'p-1',
                    luggageCount: 4,
                    luggageSize: LuggageSize.LARGE, // 4 * 3 = 12 units
                    maxDetourPercent: 50,
                }),
                makePassenger({
                    id: 'p-2',
                    luggageCount: 4,
                    luggageSize: LuggageSize.LARGE, // 4 * 3 = 12 units
                    maxDetourPercent: 50,
                }),
            ];
            const cabs = [
                makeCab({ id: 'cab-1', luggageCapacity: 12 }),
                makeCab({ id: 'cab-2', luggageCapacity: 12 }),
            ];

            const pools = formRidePools(passengers, cabs);
            // Each passenger needs 12 luggage units, so they can't share a cab with capacity 12
            expect(pools).toHaveLength(2);
        });

        it('should generate valid route stops (pickup before dropoff)', () => {
            const passengers = [
                makePassenger({
                    id: 'p-1',
                    pickup: { lat: 13.199, lng: 77.707 },
                    destination: { lat: 12.972, lng: 77.595 },
                    maxDetourPercent: 30,
                }),
                makePassenger({
                    id: 'p-2',
                    pickup: { lat: 13.195, lng: 77.710 },
                    destination: { lat: 12.935, lng: 77.625 },
                    maxDetourPercent: 30,
                }),
            ];
            const cabs = [makeCab({ id: 'cab-1' })];

            const pools = formRidePools(passengers, cabs);

            for (const pool of pools) {
                const pickedUp = new Set<string>();
                for (const stop of pool.route) {
                    if (stop.type === 'PICKUP') {
                        pickedUp.add(stop.passengerId);
                    } else {
                        // Dropoff must happen after pickup
                        expect(pickedUp.has(stop.passengerId)).toBe(true);
                    }
                }
            }
        });

        it('should assign totalDistance and estimatedTime', () => {
            const passengers = [makePassenger({ id: 'p-1' })];
            const cabs = [makeCab({ id: 'cab-1' })];

            const pools = formRidePools(passengers, cabs);
            expect(pools[0].totalDistance).toBeGreaterThan(0);
            expect(pools[0].estimatedTime).toBeGreaterThan(0);
        });
    });
});
