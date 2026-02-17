-- Smart Airport Ride Pooling — Initial Schema

-- Passengers
CREATE TABLE IF NOT EXISTS passengers (
    id              UUID PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,
    phone           VARCHAR(20)  NOT NULL,
    pickup_lat      DOUBLE PRECISION NOT NULL,
    pickup_lng      DOUBLE PRECISION NOT NULL,
    dest_lat        DOUBLE PRECISION NOT NULL,
    dest_lng        DOUBLE PRECISION NOT NULL,
    luggage_count   INTEGER NOT NULL DEFAULT 1,
    luggage_size    VARCHAR(10) NOT NULL DEFAULT 'MEDIUM'
                    CHECK (luggage_size IN ('SMALL', 'MEDIUM', 'LARGE')),
    max_detour_pct  DOUBLE PRECISION NOT NULL DEFAULT 20,
    status          VARCHAR(20) NOT NULL DEFAULT 'WAITING'
                    CHECK (status IN ('WAITING', 'MATCHED', 'IN_RIDE', 'COMPLETED', 'CANCELLED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cabs
CREATE TABLE IF NOT EXISTS cabs (
    id              UUID PRIMARY KEY,
    license_plate   VARCHAR(20)  NOT NULL UNIQUE,
    driver_name     VARCHAR(255) NOT NULL,
    seat_capacity   INTEGER NOT NULL DEFAULT 4,
    luggage_capacity INTEGER NOT NULL DEFAULT 12,
    current_lat     DOUBLE PRECISION NOT NULL,
    current_lng     DOUBLE PRECISION NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
                    CHECK (status IN ('AVAILABLE', 'IN_RIDE', 'OFFLINE')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ride Pools
CREATE TABLE IF NOT EXISTS ride_pools (
    id              UUID PRIMARY KEY,
    cab_id          UUID REFERENCES cabs(id),
    status          VARCHAR(20) NOT NULL DEFAULT 'FORMING'
                    CHECK (status IN ('FORMING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    total_distance  DOUBLE PRECISION NOT NULL DEFAULT 0,
    estimated_time  DOUBLE PRECISION NOT NULL DEFAULT 0,
    route           JSONB NOT NULL DEFAULT '[]'::jsonb,
    version         INTEGER NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ride Pool ↔ Passengers (many-to-many)
CREATE TABLE IF NOT EXISTS ride_pool_passengers (
    ride_pool_id    UUID NOT NULL REFERENCES ride_pools(id) ON DELETE CASCADE,
    passenger_id    UUID NOT NULL REFERENCES passengers(id) ON DELETE CASCADE,
    PRIMARY KEY (ride_pool_id, passenger_id)
);

-- Bookings
CREATE TABLE IF NOT EXISTS bookings (
    id              UUID PRIMARY KEY,
    passenger_id    UUID NOT NULL REFERENCES passengers(id),
    ride_pool_id    UUID NOT NULL REFERENCES ride_pools(id),
    fare            DOUBLE PRECISION NOT NULL DEFAULT 0,
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED')),
    payment_status  VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (payment_status IN ('PENDING', 'PAID', 'REFUNDED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pricing Configuration (admin-tunable)
CREATE TABLE IF NOT EXISTS pricing_config (
    id              SERIAL PRIMARY KEY,
    base_fare       DOUBLE PRECISION NOT NULL DEFAULT 50,
    distance_rate   DOUBLE PRECISION NOT NULL DEFAULT 15,
    time_rate       DOUBLE PRECISION NOT NULL DEFAULT 2,
    surge_alpha     DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    max_surge       DOUBLE PRECISION NOT NULL DEFAULT 3.0,
    luggage_fee     DOUBLE PRECISION NOT NULL DEFAULT 20,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes — designed for query patterns

-- Fast available-cab lookup (status + location)
CREATE INDEX IF NOT EXISTS idx_cabs_status_location ON cabs (status, current_lat, current_lng);

-- Active ride pool queries
CREATE INDEX IF NOT EXISTS idx_ride_pools_status_created ON ride_pools (status, created_at);

-- Pool membership lookup
CREATE INDEX IF NOT EXISTS idx_rpp_pool_id ON ride_pool_passengers (ride_pool_id);
CREATE INDEX IF NOT EXISTS idx_rpp_passenger_id ON ride_pool_passengers (passenger_id);

-- Booking history by passenger
CREATE INDEX IF NOT EXISTS idx_bookings_passenger_status ON bookings (passenger_id, status);

-- Passengers waiting for rides
CREATE INDEX IF NOT EXISTS idx_passengers_status ON passengers (status);

-- Seed initial pricing config
INSERT INTO pricing_config (base_fare, distance_rate, time_rate, surge_alpha, max_surge, luggage_fee)
VALUES (50, 15, 2, 0.5, 3.0, 20)
ON CONFLICT DO NOTHING;
