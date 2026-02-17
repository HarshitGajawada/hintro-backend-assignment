// Routing utilities — distance calculation, detour checks, stop ordering

import { Location } from '../domain/models';

const EARTH_RADIUS_KM = 6371;

/** Convert degrees → radians */
function toRad(deg: number): number {
    return (deg * Math.PI) / 180;
}

/** Haversine distance between two coordinates, in km. */
export function haversineDistance(a: Location, b: Location): number {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);

    const sinHalfDLat = Math.sin(dLat / 2);
    const sinHalfDLng = Math.sin(dLng / 2);

    const h =
        sinHalfDLat * sinHalfDLat +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinHalfDLng * sinHalfDLng;

    return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Total route distance through ordered stops. */
export function totalRouteDistance(stops: Location[]): number {
    let total = 0;
    for (let i = 1; i < stops.length; i++) {
        total += haversineDistance(stops[i - 1], stops[i]);
    }
    return total;
}

/**
 * Estimate travel time assuming an average speed.
 * @param distanceKm distance in km
 * @param avgSpeedKmh average speed (default 40 km/h for city)
 * @returns estimated minutes
 */
export function estimateTravelTime(
    distanceKm: number,
    avgSpeedKmh: number = 40,
): number {
    return (distanceKm / avgSpeedKmh) * 60;
}

/**
 * Check whether a shared route respects the passenger's detour tolerance.
 */
export function isWithinDetourTolerance(
    directDistance: number,
    sharedDistance: number,
    maxDetourPercent: number,
): boolean {
    const maxAllowed = directDistance * (1 + maxDetourPercent / 100);
    return sharedDistance <= maxAllowed;
}

/**
 * Find optimal stop ordering via permutation search.
 * Feasible because pool size k ≤ 4, so max 8 stops.
 * Falls back to nearest-neighbour for larger sets.
 */
export function findOptimalStopOrder(
    start: Location,
    stops: Location[],
): { order: number[]; distance: number } {
    const n = stops.length;

    // For larger sets, fall back to nearest-neighbour heuristic
    if (n > 8) {
        return nearestNeighbourOrder(start, stops);
    }

    let bestOrder: number[] = [];
    let bestDist = Infinity;

    const indices = stops.map((_, i) => i);

    // Generate all permutations
    const permute = (arr: number[], l: number): void => {
        if (l === arr.length) {
            let dist = haversineDistance(start, stops[arr[0]]);
            for (let i = 1; i < arr.length; i++) {
                dist += haversineDistance(stops[arr[i - 1]], stops[arr[i]]);
            }
            if (dist < bestDist) {
                bestDist = dist;
                bestOrder = [...arr];
            }
            return;
        }
        for (let i = l; i < arr.length; i++) {
            [arr[l], arr[i]] = [arr[i], arr[l]];
            permute(arr, l + 1);
            [arr[l], arr[i]] = [arr[i], arr[l]];
        }
    };

    permute(indices, 0);
    return { order: bestOrder, distance: bestDist };
}

/** Nearest-neighbour heuristic fallback for larger stop sets. */
function nearestNeighbourOrder(
    start: Location,
    stops: Location[],
): { order: number[]; distance: number } {
    const visited = new Set<number>();
    const order: number[] = [];
    let current = start;
    let totalDist = 0;

    while (visited.size < stops.length) {
        let bestIdx = -1;
        let bestDist = Infinity;

        for (let i = 0; i < stops.length; i++) {
            if (visited.has(i)) continue;
            const d = haversineDistance(current, stops[i]);
            if (d < bestDist) {
                bestDist = d;
                bestIdx = i;
            }
        }

        visited.add(bestIdx);
        order.push(bestIdx);
        totalDist += bestDist;
        current = stops[bestIdx];
    }

    return { order, distance: totalDist };
}
