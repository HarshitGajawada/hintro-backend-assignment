// Seed script — generates sample test data for Bangalore airport rides

import { v4 as uuid } from 'uuid';
import { getPool, runMigrations, closePool } from '../src/database/connection';

// Bangalore landmarks as destinations
const DESTINATIONS = [
    { name: 'MG Road', lat: 12.9716, lng: 77.5946 },
    { name: 'Koramangala', lat: 12.9352, lng: 77.6245 },
    { name: 'Whitefield', lat: 12.9698, lng: 77.7500 },
    { name: 'Indiranagar', lat: 12.9784, lng: 77.6408 },
    { name: 'HSR Layout', lat: 12.9116, lng: 77.6741 },
    { name: 'Electronic City', lat: 12.8399, lng: 77.6770 },
    { name: 'Marathahalli', lat: 12.9591, lng: 77.6974 },
    { name: 'Jayanagar', lat: 12.9250, lng: 77.5838 },
];

// Bangalore Airport area pickup points
const AIRPORT_PICKUPS = [
    { name: 'Terminal 1', lat: 13.1986, lng: 77.7066 },
    { name: 'Terminal 2', lat: 13.2000, lng: 77.7080 },
    { name: 'Arrivals Gate', lat: 13.1975, lng: 77.7050 },
    { name: 'Departures', lat: 13.2010, lng: 77.7095 },
];

async function seed(): Promise<void> {
    const pool = getPool();

    try {
        await runMigrations();

        // Clear existing data
        await pool.query('DELETE FROM bookings');
        await pool.query('DELETE FROM ride_pool_passengers');
        await pool.query('DELETE FROM ride_pools');
        await pool.query('DELETE FROM passengers');
        await pool.query('DELETE FROM cabs');

        console.log('🧹  Cleared existing data');

        // Seed cabs
        const cabData = [
            { plate: 'KA-01-AB-1234', driver: 'Rajesh Kumar', seats: 4, luggage: 12, lat: 13.199, lng: 77.707 },
            { plate: 'KA-01-CD-5678', driver: 'Suresh Reddy', seats: 4, luggage: 12, lat: 13.198, lng: 77.708 },
            { plate: 'KA-01-EF-9012', driver: 'Venkat Rao', seats: 4, luggage: 10, lat: 13.200, lng: 77.706 },
            { plate: 'KA-01-GH-3456', driver: 'Mohammed Ali', seats: 6, luggage: 18, lat: 13.197, lng: 77.709 },
            { plate: 'KA-01-IJ-7890', driver: 'Priya Sharma', seats: 4, luggage: 12, lat: 13.201, lng: 77.705 },
            { plate: 'KA-01-KL-2345', driver: 'Anand Singh', seats: 4, luggage: 12, lat: 13.196, lng: 77.710 },
            { plate: 'KA-01-MN-6789', driver: 'Deepa Nair', seats: 4, luggage: 10, lat: 13.202, lng: 77.704 },
            { plate: 'KA-01-OP-1357', driver: 'Karthik Murthy', seats: 4, luggage: 12, lat: 13.195, lng: 77.711 },
        ];

        const cabIds: string[] = [];
        for (const cab of cabData) {
            const id = uuid();
            cabIds.push(id);
            await pool.query(
                `INSERT INTO cabs (id, license_plate, driver_name, seat_capacity, luggage_capacity, current_lat, current_lng, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'AVAILABLE')`,
                [id, cab.plate, cab.driver, cab.seats, cab.luggage, cab.lat, cab.lng],
            );
        }
        console.log(`🚕  Seeded ${cabData.length} cabs`);

        // Seed passengers
        const passengerData = [
            { name: 'Amit Patel', phone: '+91-9876543201', pickup: 0, dest: 0, lugCount: 2, lugSize: 'MEDIUM', detour: 20 },
            { name: 'Sneha Iyer', phone: '+91-9876543202', pickup: 0, dest: 1, lugCount: 1, lugSize: 'LARGE', detour: 25 },
            { name: 'Ravi Shankar', phone: '+91-9876543203', pickup: 1, dest: 0, lugCount: 1, lugSize: 'SMALL', detour: 15 },
            { name: 'Pooja Mehta', phone: '+91-9876543204', pickup: 1, dest: 2, lugCount: 3, lugSize: 'MEDIUM', detour: 20 },
            { name: 'Arjun Reddy', phone: '+91-9876543205', pickup: 2, dest: 3, lugCount: 1, lugSize: 'MEDIUM', detour: 30 },
            { name: 'Lakshmi Devi', phone: '+91-9876543206', pickup: 2, dest: 1, lugCount: 2, lugSize: 'LARGE', detour: 20 },
            { name: 'Naveen Kumar', phone: '+91-9876543207', pickup: 3, dest: 4, lugCount: 1, lugSize: 'SMALL', detour: 25 },
            { name: 'Divya Nair', phone: '+91-9876543208', pickup: 0, dest: 5, lugCount: 2, lugSize: 'MEDIUM', detour: 20 },
            { name: 'Sanjay Gupta', phone: '+91-9876543209', pickup: 1, dest: 6, lugCount: 1, lugSize: 'MEDIUM', detour: 15 },
            { name: 'Meera Krishnan', phone: '+91-9876543210', pickup: 3, dest: 7, lugCount: 1, lugSize: 'LARGE', detour: 30 },
            { name: 'Vikram Singh', phone: '+91-9876543211', pickup: 0, dest: 3, lugCount: 2, lugSize: 'MEDIUM', detour: 20 },
            { name: 'Anjali Roy', phone: '+91-9876543212', pickup: 2, dest: 0, lugCount: 1, lugSize: 'SMALL', detour: 25 },
        ];

        const passengerIds: string[] = [];
        for (const p of passengerData) {
            const id = uuid();
            passengerIds.push(id);
            const pickup = AIRPORT_PICKUPS[p.pickup];
            const dest = DESTINATIONS[p.dest];
            await pool.query(
                `INSERT INTO passengers (id, name, phone, pickup_lat, pickup_lng, dest_lat, dest_lng, luggage_count, luggage_size, max_detour_pct, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'WAITING')`,
                [id, p.name, p.phone, pickup.lat, pickup.lng, dest.lat, dest.lng, p.lugCount, p.lugSize, p.detour],
            );
        }
        console.log(`👤  Seeded ${passengerData.length} passengers`);

        console.log('\n✅  Seed complete! Sample passenger IDs for testing:');
        passengerIds.forEach((id, i) => {
            console.log(`   ${passengerData[i].name}: ${id}`);
        });

        console.log('\n📋  Sample cab IDs:');
        cabIds.forEach((id, i) => {
            console.log(`   ${cabData[i].driver} (${cabData[i].plate}): ${id}`);
        });

        console.log('\n🧪  Try these API calls:');
        console.log(`   POST http://localhost:3000/api/v1/rides/request`);
        console.log(`   Body: { "passengerId": "${passengerIds[0]}" }`);
    } catch (err) {
        console.error('Seed failed:', err);
        process.exit(1);
    } finally {
        await closePool();
    }
}

seed();
