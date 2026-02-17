// ============================================================
// Unit Tests — Routing Algorithm
// ============================================================

import {
    haversineDistance,
    totalRouteDistance,
    estimateTravelTime,
    isWithinDetourTolerance,
    findOptimalStopOrder,
} from '../../src/algorithm/routing';
import { Location } from '../../src/domain/models';

describe('Routing Algorithm', () => {
    // Known distance: Bangalore Airport (BLR) to MG Road ≈ 36 km
    const blrAirport: Location = { lat: 13.1986, lng: 77.7066 };
    const mgRoad: Location = { lat: 12.9716, lng: 77.5946 };
    const koramangala: Location = { lat: 12.9352, lng: 77.6245 };
    const whitefield: Location = { lat: 12.9698, lng: 77.7500 };

    describe('haversineDistance', () => {
        it('should calculate distance between BLR Airport and MG Road (~36 km)', () => {
            const dist = haversineDistance(blrAirport, mgRoad);
            expect(dist).toBeGreaterThan(25);
            expect(dist).toBeLessThan(40);
        });

        it('should return 0 for same location', () => {
            const dist = haversineDistance(blrAirport, blrAirport);
            expect(dist).toBeCloseTo(0);
        });

        it('should be symmetric (A→B = B→A)', () => {
            const d1 = haversineDistance(blrAirport, mgRoad);
            const d2 = haversineDistance(mgRoad, blrAirport);
            expect(d1).toBeCloseTo(d2, 10);
        });
    });

    describe('totalRouteDistance', () => {
        it('should sum distances through multiple stops', () => {
            const stops = [blrAirport, whitefield, mgRoad];
            const total = totalRouteDistance(stops);
            const direct = haversineDistance(blrAirport, mgRoad);

            // Route through whitefield should be longer than direct
            expect(total).toBeGreaterThan(direct);
        });

        it('should return 0 for single stop', () => {
            expect(totalRouteDistance([blrAirport])).toBe(0);
        });

        it('should return 0 for empty array', () => {
            expect(totalRouteDistance([])).toBe(0);
        });
    });

    describe('estimateTravelTime', () => {
        it('should estimate 30 min for 20 km at 40 km/h', () => {
            const time = estimateTravelTime(20, 40);
            expect(time).toBe(30);
        });

        it('should use default speed of 40 km/h', () => {
            const time = estimateTravelTime(40);
            expect(time).toBe(60); // 40 km / 40 km/h = 1 hour
        });
    });

    describe('isWithinDetourTolerance', () => {
        it('should accept route within tolerance', () => {
            const directDist = 10;
            const sharedDist = 11.5; // 15% detour
            expect(isWithinDetourTolerance(directDist, sharedDist, 20)).toBe(true);
        });

        it('should reject route exceeding tolerance', () => {
            const directDist = 10;
            const sharedDist = 13; // 30% detour
            expect(isWithinDetourTolerance(directDist, sharedDist, 20)).toBe(false);
        });

        it('should accept exact tolerance boundary', () => {
            const directDist = 10;
            const sharedDist = 12; // exactly 20% detour
            expect(isWithinDetourTolerance(directDist, sharedDist, 20)).toBe(true);
        });
    });

    describe('findOptimalStopOrder', () => {
        it('should find optimal ordering for 3 stops', () => {
            const start = blrAirport;
            const stops = [mgRoad, koramangala, whitefield];
            const result = findOptimalStopOrder(start, stops);

            expect(result.order).toHaveLength(3);
            expect(result.distance).toBeGreaterThan(0);
            expect(new Set(result.order).size).toBe(3); // all indices unique
        });

        it('should return the only option for 1 stop', () => {
            const result = findOptimalStopOrder(blrAirport, [mgRoad]);
            expect(result.order).toEqual([0]);
        });
    });
});
