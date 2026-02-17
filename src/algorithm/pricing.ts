// Dynamic pricing engine — surge, pool discounts, luggage surcharges

import {
    LuggageSize,
    LUGGAGE_UNITS,
    PricingResult,
} from '../domain/models';
import { config } from '../config';

/** Inputs required to compute a fare */
export interface PricingInput {
    distanceKm: number;
    estimatedMinutes: number;
    poolSize: number;                // 1 = solo ride
    luggageCount: number;
    luggageSize: LuggageSize;
    currentDemand: number;           // active ride requests in area
    currentSupply: number;           // available cabs in area
}

/** Calculate fare for a passenger. */
export function calculateFare(input: PricingInput): PricingResult {
    const {
        distanceKm,
        estimatedMinutes,
        poolSize,
        luggageCount,
        luggageSize,
        currentDemand,
        currentSupply,
    } = input;

    const {
        baseFare,
        distanceRate,
        timeRate,
        surgeAlpha,
        maxSurgeMultiplier,
        luggageSurcharge: perBagFee,
    } = config.pricing;

    const distanceCharge = distanceRate * distanceKm;
    const timeCharge = timeRate * estimatedMinutes;
    let fare = baseFare + distanceCharge + timeCharge;

    // Surge pricing
    const surgeMultiplier = computeSurgeFactor(
        currentDemand,
        currentSupply,
        surgeAlpha,
        maxSurgeMultiplier,
    );
    fare *= surgeMultiplier;

    // Pool discount
    const poolDiscount = computePoolDiscount(poolSize);
    fare *= 1 - poolDiscount;

    // Luggage surcharge — first bag free
    const extraBags = Math.max(0, luggageCount - 1);
    const sizeMultiplier = LUGGAGE_UNITS[luggageSize];
    const lugSurcharge = extraBags * perBagFee * (sizeMultiplier / 2);
    fare += lugSurcharge;

    return {
        baseFare,
        distanceCharge: parseFloat(distanceCharge.toFixed(2)),
        timeCharge: parseFloat(timeCharge.toFixed(2)),
        surgeMultiplier: parseFloat(surgeMultiplier.toFixed(2)),
        poolDiscount: parseFloat(poolDiscount.toFixed(2)),
        luggageSurcharge: parseFloat(lugSurcharge.toFixed(2)),
        totalFare: parseFloat(fare.toFixed(2)),
    };
}

/** Surge factor based on supply/demand ratio. */
export function computeSurgeFactor(
    demand: number,
    supply: number,
    alpha: number,
    maxMultiplier: number,
): number {
    if (supply <= 0) return maxMultiplier; // extreme scarcity
    const raw = 1 + alpha * ((demand - supply) / supply);
    return Math.min(Math.max(raw, 1.0), maxMultiplier);
}

/** Pool discount — 10% off per extra rider, max 30%. */
export function computePoolDiscount(poolSize: number): number {
    if (poolSize <= 1) return 0;
    return Math.min(0.1 * (poolSize - 1), 0.3);
}
