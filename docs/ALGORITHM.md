# Algorithm Documentation

## Overview

The Smart Airport Ride Pooling system uses three core algorithms:

1. **Passenger Pooling** — graph-based matching to group compatible passengers
2. **Route Optimization** — constrained permutation search for stop ordering
3. **Dynamic Pricing** — formula-based fare calculation with surge and discounts

---

## 1. Passenger Pooling Algorithm

### Approach: Modified Graph-Based Matching with Constraint Satisfaction

**Phase 1 — Compatibility Graph Construction**

Build a weighted undirected graph:
- **Nodes** = waiting passengers
- **Edges** = compatible pairs (route overlap within detour tolerance)
- **Weight** = inverse of maximum detour (better overlap → higher weight)

Two passengers A and B are compatible if **at least one** route ordering satisfies both their detour tolerances:
- Ordering 1: A.pickup → B.pickup → B.dest → A.dest
- Ordering 2: B.pickup → A.pickup → A.dest → B.dest

```
Compatibility Check:
  directDistA = haversine(A.pickup, A.dest)
  sharedDistAB = haversine(A.pickup, B.pickup) + haversine(B.pickup, B.dest) + haversine(B.dest, A.dest)
  detourA = sharedDistAB / directDistA - 1
  IF detourA ≤ A.maxDetourPercent/100 AND detourB ≤ B.maxDetourPercent/100:
    edge.weight = 1 / (1 + max(detourA, detourB))
```

| Metric | Value |
|--------|-------|
| Time Complexity | O(n²) — check all pairs |
| Space Complexity | O(n²) — store all edges |

**Phase 2 — Greedy Pool Formation**

1. Sort all edges by weight (descending — best matches first)
2. Iterate through edges, merging passengers into pools:
   - If both unassigned → create new pool
   - If one assigned → add the other to existing pool
   - If both assigned to different pools → merge pools
3. Skip merge if it would violate:
   - Seat capacity (typically 4 per cab)
   - Luggage capacity (in luggage units: SMALL=1, MEDIUM=2, LARGE=3)

| Metric | Value |
|--------|-------|
| Time Complexity | O(E log E) for sorting + O(E·α(n)) for merges ≈ **O(n² log n)** |
| Space Complexity | O(n) — pool tracking maps |

**Phase 3 — Route Optimization per Pool**

For each formed pool, find the shortest route visiting all pickups and dropoffs with the constraint that each passenger must be picked up before being dropped off.

Uses backtracking with pruning:
- Generate all valid orderings of 2k stops (k passengers × 2)
- Valid = pickup(passenger) always before dropoff(passenger)
- Prune if current distance already exceeds best known

Since k ≤ 4 (pool size), the number of valid orderings is small:

| Pool Size (k) | Stops (2k) | Valid orderings | Max permutations |
|---------------|-----------|-----------------|------------------|
| 1 | 2 | 1 | 1 |
| 2 | 4 | 8 | 24 |
| 3 | 6 | 90 | 720 |
| 4 | 8 | 2,520 | 40,320 |

| Metric | Value |
|--------|-------|
| Time Complexity | O(k!) but k ≤ 4, so effectively **O(1)** |
| Space Complexity | O(k) |

### Overall Complexity

| Phase | Time | Space |
|-------|------|-------|
| Compatibility Graph | O(n²) | O(n²) |
| Greedy Matching | O(n² log n) | O(n) |
| Route Optimization | O(1) per pool | O(1) |
| **Total** | **O(n²)** | **O(n²)** |

Where n = number of waiting passengers.

---

## 2. Route Optimization

### Haversine Distance

Computes great-circle distance between two coordinates on Earth.

```
a = sin²(Δlat/2) + cos(lat1) · cos(lat2) · sin²(Δlng/2)
distance = 2 · R · arcsin(√a)
```

| Metric | Value |
|--------|-------|
| Time & Space | O(1) |

### Detour Tolerance Validation

```
isValid = sharedDistance ≤ directDistance × (1 + maxDetourPercent/100)
```

A passenger with 20% detour tolerance on a 30km direct route accepts up to 36km shared distance.

### Travel Time Estimation

```
estimatedMinutes = (distanceKm / avgSpeedKmh) × 60
```

Default average speed: 40 km/h (urban driving).

---

## 3. Dynamic Pricing

### Formula

```
fare = baseFare + (distanceRate × distanceKm) + (timeRate × minutes)
fare *= surgeFactor
fare *= (1 - poolDiscount)
fare += luggageSurcharge
```

### Surge Pricing

```
surgeFactor = clamp(1 + α × (demand - supply) / supply, 1.0, maxSurge)

Where:
  α = 0.5 (sensitivity parameter)
  maxSurge = 3.0 (cap)
```

| Demand/Supply Ratio | Surge Factor |
|---------------------|-------------|
| 1.0 (balanced) | 1.0× |
| 1.5 | 1.25× |
| 2.0 | 1.5× |
| 3.0 | 2.0× |
| 5.0+ | 3.0× (capped) |

### Pool Discount

```
discount = min(0.10 × (poolSize - 1), 0.30)
```

| Pool Size | Discount |
|-----------|----------|
| 1 (solo) | 0% |
| 2 | 10% |
| 3 | 20% |
| 4 | 30% (max) |

### Luggage Surcharge

```
extraBags = max(0, luggageCount - 1)
surcharge = extraBags × perBagFee × (sizeUnits / 2)
```

First bag is free. Size multiplier: SMALL=0.5×, MEDIUM=1×, LARGE=1.5×.

| Metric | Value |
|--------|-------|
| Time & Space | O(1) |
