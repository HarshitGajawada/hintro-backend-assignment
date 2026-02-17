# Architecture Documentation

## High-Level Architecture (HLD)

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENT LAYER                             │
│  (Postman / cURL / Frontend App / Mobile App)                   │
└─────────────────────┬───────────────────────────────────────────┘
                      │ HTTP/REST (JSON)
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                     API GATEWAY LAYER                            │
│  ┌──────────┐  ┌──────────────┐  ┌────────────┐                │
│  │  Rate    │  │  Request     │  │  Error     │                │
│  │  Limiter │→ │  Logger      │→ │  Handler   │                │
│  │(6K/min) │  │  (latency)   │  │  (global)  │                │
│  └──────────┘  └──────────────┘  └────────────┘                │
│  ┌───────────────────────────────────────────────┐              │
│  │  Express.js Router                             │              │
│  │  /passengers  /cabs  /rides  /bookings         │              │
│  │  /health      /metrics    /api-docs            │              │
│  └───────────────────────────────────────────────┘              │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                    SERVICE LAYER                                 │
│  ┌────────────────┐ ┌──────────────┐ ┌────────────────────┐    │
│  │  RideService   │ │ BookingService│ │CancellationService │    │
│  │  - requestRide │ │ - create     │ │  - cancelRide      │    │
│  │  - completeRide│ │ - cancel     │ │  - mutex lock      │    │
│  │  - getFare     │ │ - complete   │ │  - event emit      │    │
│  └───────┬────────┘ └──────┬───────┘ └─────────┬──────────┘    │
│          │                 │                    │               │
│          ▼                 ▼                    ▼               │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │              ALGORITHM ENGINE                            │    │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────────┐          │    │
│  │  │  Pooling │  │  Routing │  │   Pricing    │          │    │
│  │  │  O(n²)   │  │  O(k!)   │  │   O(1)      │          │    │
│  │  └──────────┘  └──────────┘  └──────────────┘          │    │
│  └─────────────────────────────────────────────────────────┘    │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│              CONCURRENCY LAYER                                   │
│  ┌──────────────────┐  ┌──────────────────────────────┐         │
│  │  PoolLockManager │  │  CancellationManager         │         │
│  │  Map<id, Mutex>  │  │  EventEmitter (pub/sub)      │         │
│  │  per-pool lock   │  │  real-time propagation       │         │
│  └──────────────────┘  └──────────────────────────────┘         │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                   DATA LAYER                                     │
│  ┌──────────────────────────────────────────────┐               │
│  │  Repository Interfaces (dependency inversion) │               │
│  │  IPassengerRepo  ICabRepo  IRidePoolRepo     │               │
│  └───────────────────────┬──────────────────────┘               │
│                          │                                       │
│  ┌───────────────────────┼──────────────────────┐               │
│  │  PostgreSQL Repos     │    Redis Cache        │               │
│  │  - Connection Pool    │    - Metrics (5s TTL)  │               │
│  │  - Optimistic Locking │    - Pool data (30s)   │               │
│  │  - Transactions       │    - Demand counters   │               │
│  └───────────────────────┴──────────────────────┘               │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌──────────────────────────────┬──────────────────────────────────┐
│        PostgreSQL 15         │          Redis 7                  │
│  - passengers, cabs,         │  - Metrics cache (5s TTL)        │
│    ride_pools, bookings      │  - Pool data cache (30s TTL)     │
│  - Indexed queries           │  - Demand counter (INCR)         │
│  - Optimistic locking        │  - Surge pricing feed            │
└──────────────────────────────┴──────────────────────────────────┘
```

## Low-Level Design (LLD)

### Class Diagram

```
┌──────────────────────────┐     ┌──────────────────────────┐
│      «interface»         │     │      «interface»         │
│   IPassengerRepository   │     │     ICabRepository       │
├──────────────────────────┤     ├──────────────────────────┤
│ + create(dto): Passenger │     │ + create(dto): Cab       │
│ + findById(id): Passenger│     │ + findAvailable(): Cab[] │
│ + findByStatus(): []     │     │ + updateStatus()         │
│ + updateStatus()         │     │ + countByStatus()        │
│ + countByStatus(): number│     └──────────┬───────────────┘
└──────────┬───────────────┘                │
           │ implements                     │ implements
           ▼                                ▼
┌──────────────────────────┐     ┌──────────────────────────┐
│   PassengerRepository    │     │     CabRepository        │
│   (PostgreSQL impl)      │     │   (PostgreSQL impl)      │
└──────────────────────────┘     └──────────────────────────┘

┌──────────────────────────┐     ┌──────────────────────────┐
│      «interface»         │     │      «interface»         │
│   IRidePoolRepository    │     │   IBookingRepository     │
├──────────────────────────┤     ├──────────────────────────┤
│ + create(pool): RidePool │     │ + create(dto): Booking   │
│ + findById(id): RidePool │     │ + findByPassengerId()    │
│ + updateStatus(version)  │◄───►│ + updateStatus()         │
│ + addPassenger()         │     └──────────┬───────────────┘
│ + removePassenger()      │                │ implements
│ + updateRoute()          │                ▼
└──────────┬───────────────┘     ┌──────────────────────────┐
           │ implements          │   BookingRepository      │
           ▼                     └──────────────────────────┘
┌──────────────────────────┐
│   RidePoolRepository     │
│  (optimistic locking)    │
└──────────────────────────┘

┌──────────────────────────┐
│       RideService        │──────────────────────────────────┐
├──────────────────────────┤                                  │
│ - passengerRepo          │     ┌──────────────────────────┐ │
│ - cabRepo                │     │    BookingService        │ │
│ - ridePoolRepo           │────►├──────────────────────────┤ │
│ - bookingService         │     │ + createBooking()        │ │
├──────────────────────────┤     │ + cancelBooking()        │ │
│ + requestRide(passId)    │     │ + completeBookings()     │ │
│ + getRidePool(id)        │     └──────────────────────────┘ │
│ + getFareEstimate()      │                                  │
│ + completeRide()         │     ┌──────────────────────────┐ │
│ + getMetrics()           │     │  CancellationService     │ │
└──────────────────────────┘     ├──────────────────────────┤ │
                                 │ + cancelRide(poolId,     │◄┘
     ┌─────────────┐            │     passId, reason)      │
     │PoolLockMgr  │◄───────────│ - acquires per-pool lock │
     ├─────────────┤            └──────────────────────────┘
     │ acquire(id) │
     │ release()   │            ┌──────────────────────────┐
     │ isLocked()  │            │  CancellationManager     │
     └─────────────┘            ├──────────────────────────┤
                                │ + emitCancellation()     │
                                │ + emitPoolUpdate()       │
                                │ + onPoolCancellation()   │
                                └──────────────────────────┘
```

### Design Patterns Used

| Pattern | Where | Purpose |
|---------|-------|---------|
| **Repository** | `repository/interfaces.ts` → `repository/*.ts` | Decouples domain logic from data storage; enables testing with mocks |
| **Strategy** | `algorithm/pricing.ts` | Pricing engine can be swapped or extended (different surge strategies) |
| **Observer** | `CancellationManager` (EventEmitter) | Decoupled real-time event propagation for cancellations |
| **Factory** | `formRidePools()` | Creates RidePool objects with computed routes and assigned cabs |
| **Mutex/Lock** | `PoolLockManager` | Serializes concurrent access to shared pool state |
| **Optimistic Locking** | `RidePoolRepository.updateStatus()` | Prevents lost-update race conditions at DB level |
| **Dependency Injection** | Service constructors | Services receive repository interfaces, not concrete implementations |

### Database Schema (ER Diagram)

```
┌──────────────┐     ┌───────────────────┐     ┌──────────────┐
│  passengers  │     │ ride_pool_         │     │  ride_pools  │
├──────────────┤     │ passengers         │     ├──────────────┤
│ PK id        │◄────┤ FK passenger_id    │────►│ PK id        │
│ name         │     │ FK ride_pool_id    │     │ FK cab_id    │
│ phone        │     └───────────────────┘     │ status       │
│ pickup_lat   │                                │ route (JSONB)│
│ pickup_lng   │     ┌──────────────┐          │ total_dist   │
│ dest_lat     │     │   bookings   │          │ est_time     │
│ dest_lng     │     ├──────────────┤          │ version      │
│ luggage_count│◄────┤ FK passenger │          └──────┬───────┘
│ luggage_size │     │ FK ride_pool │──────────────────┘
│ max_detour   │     │ fare         │
│ status       │     │ status       │          ┌──────────────┐
└──────────────┘     │ payment_stat │          │    cabs      │
                     └──────────────┘          ├──────────────┤
                                               │ PK id        │
                                               │ license_plate│
                                               │ driver_name  │
                                               │ seat_cap     │
                                               │ luggage_cap  │
                                               │ current_lat  │
                                               │ current_lng  │
                                               │ status       │
                                               └──────────────┘
```

### Indexing Strategy

| Index | Columns | Query Pattern | Type |
|-------|---------|--------------|------|
| `idx_cabs_status_location` | `status, current_lat, current_lng` | Find available cabs near airport | Composite B-tree |
| `idx_ride_pools_status_created` | `status, created_at` | Active pool queries | Composite B-tree |
| `idx_rpp_pool_id` | `ride_pool_id` | Pool membership lookup | B-tree |
| `idx_rpp_passenger_id` | `passenger_id` | Passenger's pool lookup | B-tree |
| `idx_bookings_passenger_status` | `passenger_id, status` | Booking history | Composite B-tree |
| `idx_passengers_status` | `status` | Waiting passenger queries | B-tree |

### Concurrency Handling Strategy

```
                ┌─────────────────────────────────────┐
                │       Concurrent Requests            │
                │  POST /rides/1/cancel (Passenger A)  │
                │  POST /rides/1/cancel (Passenger B)  │
                └────────────┬────────────────────────┘
                             │
                             ▼
                ┌─────────────────────────────┐
                │    PoolLockManager           │
                │    Map<poolId, async-mutex>   │
                │                              │
                │    Pool 1: 🔒 LOCKED         │
                │    Pool 2: 🔓 UNLOCKED       │
                └────────────┬────────────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼                              ▼
    ┌─────────────────┐           ┌─────────────────┐
    │  Request A       │           │  Request B       │
    │  ✅ Acquires     │           │  ⏳ Waits for    │
    │  lock for Pool 1 │           │  lock on Pool 1  │
    │  → Processes     │           │                  │
    │  → Releases lock │           │  ✅ Then acquires│
    └─────────────────┘           │  → Processes     │
                                  └─────────────────┘

    DB Level: Optimistic Locking (version column)
    ┌────────────────────────────────────────────────┐
    │ UPDATE ride_pools                               │
    │ SET status='CANCELLED', version=version+1       │
    │ WHERE id=$1 AND version=$2  ← must match        │
    │                                                  │
    │ If version mismatch → ConcurrencyError (409)     │
    └────────────────────────────────────────────────┘
```

### Scalability: Multi-Core Cluster Mode

```
┌─────────────────────────────────────────────────────┐
│                  MASTER PROCESS                      │
│  - Forks N workers (one per CPU core)               │
│  - Auto-restarts crashed workers                    │
│  - Graceful shutdown (SIGTERM → all workers)        │
└──────────┬──────────┬──────────┬──────────┬─────────┘
           │          │          │          │
           ▼          ▼          ▼          ▼
     ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
     │ Worker 1 │ │ Worker 2 │ │ Worker 3 │ │ Worker N │
     │ Express  │ │ Express  │ │ Express  │ │ Express  │
     │ Server   │ │ Server   │ │ Server   │ │ Server   │
     └──────────┘ └──────────┘ └──────────┘ └──────────┘
           │          │          │          │
           └──────────┴──────────┴──────────┘
                      │
         OS-level port sharing (round-robin)
         Each worker: independent event loop
         Shared:      PostgreSQL pool, Redis
```

**Capacity Planning:**

| Config | Value | Justification |
|--------|-------|---------------|
| Workers | N CPU cores | Linear scaling for I/O-bound Express |
| DB Pool | 50 connections | Handles burst from all workers |
| Redis | Shared singleton | Sub-ms reads, demand tracking |
| Rate Limit | 6000 req/min per IP | Allows 100 RPS sustained |

Start: `npm run start:cluster`
