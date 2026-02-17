// Server Entry Point

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import YAML from 'yamljs';
import swaggerUi from 'swagger-ui-express';

import { config } from './config';
import { runMigrations, closePool } from './database/connection';
import { getRedisClient, closeRedis, cacheIncrement } from './database/redis';
import { apiRateLimiter, errorHandler, requestLogger } from './middleware';
import passengerHandler from './handler/passengerHandler';
import cabHandler from './handler/cabHandler';
import rideHandler from './handler/rideHandler';
import bookingHandler from './handler/bookingHandler';
import { RideService } from './service/RideService';
import { BookingService } from './service/BookingService';
import { PassengerRepository } from './repository/PassengerRepository';
import { CabRepository } from './repository/CabRepository';
import { RidePoolRepository } from './repository/RidePoolRepository';
import { BookingRepository } from './repository/BookingRepository';

const app = express();

// Shared service instances (avoid re-creating per request)
const passengerRepo = new PassengerRepository();
const cabRepo = new CabRepository();
const ridePoolRepo = new RidePoolRepository();
const bookingRepo = new BookingRepository();
const bookingService = new BookingService(bookingRepo);
const rideService = new RideService(passengerRepo, cabRepo, ridePoolRepo, bookingService);

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(requestLogger);
app.use('/api/v1', apiRateLimiter);

app.use('/api/v1/rides', (_req, _res, next) => {
    cacheIncrement('demand:current', 60).catch(() => { });
    next();
});

try {
    const swaggerDoc = YAML.load(path.join(__dirname, '../docs/swagger.yaml'));
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc, {
        customCss: '.swagger-ui .topbar { display: none }',
        customSiteTitle: 'Airport Ride Pooling API',
    }));
} catch (err) {
    console.warn('⚠️  Swagger doc not found, skipping API docs setup');
}

app.use('/api/v1/passengers', passengerHandler);
app.use('/api/v1/cabs', cabHandler);
app.use('/api/v1/rides', rideHandler);
app.use('/api/v1/bookings', bookingHandler);

app.get('/api/v1/health', (_req, res) => {
    res.json({
        status: 'healthy',
        version: '1.0.0',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
    });
});

app.get('/api/v1/metrics', async (_req, res, next) => {
    try {
        const metrics = await rideService.getMetrics();
        res.json(metrics);
    } catch (err) {
        next(err);
    }
});

app.use(errorHandler);

async function startServer(): Promise<void> {
    try {
        // Connect to databases
        await runMigrations();
        await getRedisClient();
        console.log('✅  Database ready');

        app.listen(config.port, () => {
            console.log(`
╔══════════════════════════════════════════════════════╗
║   🚕  Airport Ride Pooling API                       ║
║   Running on: http://localhost:${config.port}                 ║
║   API Docs:   http://localhost:${config.port}/api-docs        ║
║   Environment: ${config.nodeEnv.padEnd(38)}║
╚══════════════════════════════════════════════════════╝
      `);
        });
    } catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('🛑  Shutting down gracefully...');
    await closeRedis();
    await closePool();
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('🛑  Shutting down gracefully...');
    await closeRedis();
    await closePool();
    process.exit(0);
});

startServer();

export default app;
