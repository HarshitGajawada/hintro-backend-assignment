// Passenger pooling — graph-based matching + greedy formation + route optimisation

import { v4 as uuid } from 'uuid';
import {
    Passenger,
    Cab,
    Location,
    RidePool,
    RidePoolStatus,
    RouteStop,
    LUGGAGE_UNITS,
} from '../domain/models';
import {
    haversineDistance,
    isWithinDetourTolerance,
    findOptimalStopOrder,
    estimateTravelTime,
} from './routing';



/** Weighted edge between two passengers in the compatibility graph */
interface CompatibilityEdge {
    passengerA: string; // id
    passengerB: string; // id
    weight: number;     // route overlap score (higher = better)
}

/** Internal working pool during formation */
interface WorkingPool {
    id: string;
    passengerIds: Set<string>;
    totalLuggageUnits: number;
}



/**
 * Group waiting passengers into ride pools and assign cabs.
 */
export function formRidePools(
    passengers: Passenger[],
    cabs: Cab[],
    maxSeats: number = 4,
): RidePool[] {
    if (passengers.length === 0 || cabs.length === 0) return [];

    const pMap = new Map(passengers.map((p) => [p.id, p]));

    // Build compatibility graph
    const edges = buildCompatibilityGraph(passengers);

    // Greedy pool formation
    const workingPools = greedyPoolFormation(edges, pMap, cabs, maxSeats);

    // Convert to RidePool with optimised routes
    const ridePools: RidePool[] = [];
    let cabIdx = 0;

    for (const wp of workingPools) {
        if (cabIdx >= cabs.length) break; // no more cabs

        const poolPassengers = [...wp.passengerIds].map((id) => pMap.get(id)!);
        const cab = cabs[cabIdx++];

        // Optimise route
        const route = optimisePoolRoute(cab, poolPassengers);
        const stops = route.map((s) => s.location);
        let totalDist = 0;
        if (stops.length > 0) {
            totalDist = haversineDistance(cab.currentLocation, stops[0]);
            for (let i = 1; i < stops.length; i++) {
                totalDist += haversineDistance(stops[i - 1], stops[i]);
            }
        }

        ridePools.push({
            id: uuid(),
            cabId: cab.id,
            status: RidePoolStatus.CONFIRMED,
            passengers: [...wp.passengerIds],
            route,
            totalDistance: parseFloat(totalDist.toFixed(2)),
            estimatedTime: parseFloat(estimateTravelTime(totalDist).toFixed(1)),
            version: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
    }

    return ridePools;
}


/**
 * Build weighted compatibility graph between passenger pairs.
 * Weight = inverse of extra detour (better overlap → higher weight).
 */
function buildCompatibilityGraph(passengers: Passenger[]): CompatibilityEdge[] {
    const edges: CompatibilityEdge[] = [];

    for (let i = 0; i < passengers.length; i++) {
        for (let j = i + 1; j < passengers.length; j++) {
            const a = passengers[i];
            const b = passengers[j];

            const directA = haversineDistance(a.pickup, a.destination);
            const directB = haversineDistance(b.pickup, b.destination);

            // Shared route: A.pickup → B.pickup → B.dest → A.dest  (and vice-versa)
            // Pick the combination with less total detour
            const sharedAB =
                haversineDistance(a.pickup, b.pickup) +
                haversineDistance(b.pickup, b.destination) +
                haversineDistance(b.destination, a.destination);

            const sharedBA =
                haversineDistance(b.pickup, a.pickup) +
                haversineDistance(a.pickup, a.destination) +
                haversineDistance(a.destination, b.destination);

            const detourA_AB = sharedAB - directA;
            const detourB_AB = sharedAB - directB;
            const detourA_BA = sharedBA - directA;
            const detourB_BA = sharedBA - directB;

            // Check if either ordering satisfies both passengers' tolerance
            const okAB =
                isWithinDetourTolerance(directA, sharedAB, a.maxDetourPercent) &&
                isWithinDetourTolerance(directB, sharedAB, b.maxDetourPercent);

            const okBA =
                isWithinDetourTolerance(directA, sharedBA, a.maxDetourPercent) &&
                isWithinDetourTolerance(directB, sharedBA, b.maxDetourPercent);

            if (!okAB && !okBA) continue; // incompatible

            // Weight = 1 / (1 + min extra detour)   — higher is better
            const minDetour = okAB
                ? Math.max(detourA_AB, detourB_AB)
                : Math.max(detourA_BA, detourB_BA);

            edges.push({
                passengerA: a.id,
                passengerB: b.id,
                weight: 1 / (1 + Math.max(0, minDetour)),
            });
        }
    }

    return edges;
}


/**
 * Greedily merge passengers along highest-weight edges while
 * respecting seat and luggage capacity.
 */
function greedyPoolFormation(
    edges: CompatibilityEdge[],
    pMap: Map<string, Passenger>,
    cabs: Cab[],
    maxSeats: number,
): WorkingPool[] {
    // Sort edges descending by weight (best matches first)
    edges.sort((a, b) => b.weight - a.weight);

    // Map passenger → pool id
    const passengerPool = new Map<string, string>();
    const pools = new Map<string, WorkingPool>();

    // Determine capacity — use the minimum cab capacity as baseline
    const cabSeatCap = cabs.length > 0
        ? Math.min(...cabs.map((c) => c.seatCapacity))
        : maxSeats;
    const cabLuggageCap = cabs.length > 0
        ? Math.min(...cabs.map((c) => c.luggageCapacity))
        : 12;

    for (const edge of edges) {
        const { passengerA, passengerB } = edge;
        const poolIdA = passengerPool.get(passengerA);
        const poolIdB = passengerPool.get(passengerB);

        if (poolIdA && poolIdB && poolIdA === poolIdB) continue; // already same pool

        const pA = pMap.get(passengerA)!;
        const pB = pMap.get(passengerB)!;
        const luggageA = pA.luggageCount * LUGGAGE_UNITS[pA.luggageSize];
        const luggageB = pB.luggageCount * LUGGAGE_UNITS[pB.luggageSize];

        if (poolIdA && poolIdB) {
            // Merge two existing pools
            const poolA = pools.get(poolIdA)!;
            const poolB = pools.get(poolIdB)!;
            const mergedSize = poolA.passengerIds.size + poolB.passengerIds.size;
            const mergedLuggage = poolA.totalLuggageUnits + poolB.totalLuggageUnits;

            if (mergedSize > cabSeatCap || mergedLuggage > cabLuggageCap) continue;

            // Merge B into A
            for (const pid of poolB.passengerIds) {
                poolA.passengerIds.add(pid);
                passengerPool.set(pid, poolIdA);
            }
            poolA.totalLuggageUnits = mergedLuggage;
            pools.delete(poolIdB);

        } else if (poolIdA) {
            // Add B to A's pool
            const pool = pools.get(poolIdA)!;
            if (pool.passengerIds.size >= cabSeatCap) continue;
            if (pool.totalLuggageUnits + luggageB > cabLuggageCap) continue;
            pool.passengerIds.add(passengerB);
            pool.totalLuggageUnits += luggageB;
            passengerPool.set(passengerB, poolIdA);

        } else if (poolIdB) {
            // Add A to B's pool
            const pool = pools.get(poolIdB)!;
            if (pool.passengerIds.size >= cabSeatCap) continue;
            if (pool.totalLuggageUnits + luggageA > cabLuggageCap) continue;
            pool.passengerIds.add(passengerA);
            pool.totalLuggageUnits += luggageA;
            passengerPool.set(passengerA, poolIdB);

        } else {
            // Create new pool with both passengers
            if (luggageA + luggageB > cabLuggageCap) continue;
            const newPoolId = uuid();
            const pool: WorkingPool = {
                id: newPoolId,
                passengerIds: new Set([passengerA, passengerB]),
                totalLuggageUnits: luggageA + luggageB,
            };
            pools.set(newPoolId, pool);
            passengerPool.set(passengerA, newPoolId);
            passengerPool.set(passengerB, newPoolId);
        }
    }

    // Unmatched passengers become solo pools
    for (const [pid] of pMap) {
        if (!passengerPool.has(pid)) {
            const p = pMap.get(pid)!;
            const soloId = uuid();
            pools.set(soloId, {
                id: soloId,
                passengerIds: new Set([pid]),
                totalLuggageUnits: p.luggageCount * LUGGAGE_UNITS[p.luggageSize],
            });
        }
    }

    return [...pools.values()];
}


/**
 * Optimise pickup/dropoff ordering for a pool.
 * Constraint: pickup before dropoff for each passenger.
 * Uses backtracking with pruning.
 */
function optimisePoolRoute(cab: Cab, passengers: Passenger[]): RouteStop[] {
    if (passengers.length === 0) return [];

    if (passengers.length === 1) {
        const p = passengers[0];
        return [
            { location: p.pickup, passengerId: p.id, type: 'PICKUP', order: 0 },
            { location: p.destination, passengerId: p.id, type: 'DROPOFF', order: 1 },
        ];
    }

    // Build all stops
    const allStops: { location: Location; passengerId: string; type: 'PICKUP' | 'DROPOFF' }[] = [];
    for (const p of passengers) {
        allStops.push({ location: p.pickup, passengerId: p.id, type: 'PICKUP' });
        allStops.push({ location: p.destination, passengerId: p.id, type: 'DROPOFF' });
    }

    // Use findOptimalStopOrder but filtered to valid orderings
    // (pickup before dropoff for each passenger)
    const bestRoute = findBestValidRoute(cab.currentLocation, allStops, passengers);

    return bestRoute.map((stop, idx) => ({
        ...stop,
        order: idx,
    }));
}

interface StopCandidate {
    location: Location;
    passengerId: string;
    type: 'PICKUP' | 'DROPOFF';
}

/** Find the shortest valid route where pickup always precedes dropoff. */
function findBestValidRoute(
    start: Location,
    stops: StopCandidate[],
    passengers: Passenger[],
): StopCandidate[] {
    let bestDist = Infinity;
    let bestRoute: StopCandidate[] = [];

    const n = stops.length;
    const used = new Array(n).fill(false);
    const pickedUp = new Set<string>();
    const current: StopCandidate[] = [];

    function backtrack(prevLoc: Location, dist: number): void {
        if (dist >= bestDist) return; // prune

        if (current.length === n) {
            bestDist = dist;
            bestRoute = [...current];
            return;
        }

        for (let i = 0; i < n; i++) {
            if (used[i]) continue;

            const stop = stops[i];

            // Constraint: can't drop off before picking up
            if (stop.type === 'DROPOFF' && !pickedUp.has(stop.passengerId)) continue;

            used[i] = true;
            current.push(stop);
            if (stop.type === 'PICKUP') pickedUp.add(stop.passengerId);

            const d = haversineDistance(prevLoc, stop.location);
            backtrack(stop.location, dist + d);

            if (stop.type === 'PICKUP') pickedUp.delete(stop.passengerId);
            current.pop();
            used[i] = false;
        }
    }

    backtrack(start, 0);
    return bestRoute;
}
