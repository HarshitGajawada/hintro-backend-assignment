// ============================================================
// Unit Tests — Dynamic Pricing
// ============================================================

import {
    calculateFare,
    computeSurgeFactor,
    computePoolDiscount,
    PricingInput,
} from '../../src/algorithm/pricing';
import { LuggageSize } from '../../src/domain/models';

describe('Dynamic Pricing', () => {
    describe('computeSurgeFactor', () => {
        it('should return 1.0 when supply meets demand', () => {
            expect(computeSurgeFactor(10, 10, 0.5, 3.0)).toBe(1.0);
        });

        it('should increase when demand exceeds supply', () => {
            const surge = computeSurgeFactor(20, 10, 0.5, 3.0);
            expect(surge).toBeGreaterThan(1.0);
            expect(surge).toBe(1.5); // 1 + 0.5 * (20-10)/10 = 1.5
        });

        it('should cap at max multiplier', () => {
            const surge = computeSurgeFactor(100, 1, 0.5, 3.0);
            expect(surge).toBe(3.0);
        });

        it('should never go below 1.0', () => {
            const surge = computeSurgeFactor(5, 20, 0.5, 3.0);
            expect(surge).toBe(1.0);
        });

        it('should return max when supply is 0', () => {
            expect(computeSurgeFactor(10, 0, 0.5, 3.0)).toBe(3.0);
        });
    });

    describe('computePoolDiscount', () => {
        it('should give 0% discount for solo ride', () => {
            expect(computePoolDiscount(1)).toBe(0);
        });

        it('should give 10% discount for 2 riders', () => {
            expect(computePoolDiscount(2)).toBe(0.1);
        });

        it('should give 20% discount for 3 riders', () => {
            expect(computePoolDiscount(3)).toBe(0.2);
        });

        it('should cap discount at 30%', () => {
            expect(computePoolDiscount(4)).toBe(0.3);
            expect(computePoolDiscount(5)).toBe(0.3); // still 30%
        });
    });

    describe('calculateFare', () => {
        const baseInput: PricingInput = {
            distanceKm: 10,
            estimatedMinutes: 15,
            poolSize: 1,
            luggageCount: 1,
            luggageSize: LuggageSize.MEDIUM,
            currentDemand: 10,
            currentSupply: 10,
        };

        it('should calculate base fare correctly', () => {
            const result = calculateFare(baseInput);
            // baseFare(50) + distance(15*10) + time(2*15) = 50 + 150 + 30 = 230
            // No surge (demand=supply), no pool discount (solo), no luggage surcharge (1 bag free)
            expect(result.totalFare).toBe(230);
            expect(result.surgeMultiplier).toBe(1);
            expect(result.poolDiscount).toBe(0);
            expect(result.luggageSurcharge).toBe(0);
        });

        it('should apply pool discount for shared ride', () => {
            const result = calculateFare({ ...baseInput, poolSize: 3 });
            // 230 * (1 - 0.2) = 184
            expect(result.totalFare).toBe(184);
            expect(result.poolDiscount).toBe(0.2);
        });

        it('should apply surge pricing', () => {
            const result = calculateFare({
                ...baseInput,
                currentDemand: 30,
                currentSupply: 10,
            });
            // surge = 1 + 0.5 * (30-10)/10 = 2.0
            // 230 * 2.0 = 460
            expect(result.surgeMultiplier).toBe(2);
            expect(result.totalFare).toBe(460);
        });

        it('should add luggage surcharge for extra bags', () => {
            const result = calculateFare({
                ...baseInput,
                luggageCount: 3,
                luggageSize: LuggageSize.LARGE,
            });
            // Extra bags = 3-1 = 2, LARGE size multiplier = 3/2 = 1.5
            // Surcharge = 2 * 20 * 1.5 = 60
            expect(result.luggageSurcharge).toBe(60);
            expect(result.totalFare).toBe(290); // 230 + 60
        });

        it('should combine surge + pool discount + luggage', () => {
            const result = calculateFare({
                ...baseInput,
                poolSize: 2,
                luggageCount: 2,
                luggageSize: LuggageSize.SMALL,
                currentDemand: 20,
                currentSupply: 10,
            });
            // base = 230
            // surge = 1.5 → 230 * 1.5 = 345
            // pool discount 10% → 345 * 0.9 = 310.50
            // luggage: 1 extra * 20 * (1/2) = 10
            // total = 310.50 + 10 = 320.50
            expect(result.surgeMultiplier).toBe(1.5);
            expect(result.poolDiscount).toBe(0.1);
            expect(result.totalFare).toBe(320.5);
        });
    });
});
