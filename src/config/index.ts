import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
    port: number;
    nodeEnv: string;
    db: {
        host: string;
        port: number;
        name: string;
        user: string;
        password: string;
        maxConnections: number;
    };
    redis: {
        host: string;
        port: number;
    };
    rateLimit: {
        windowMs: number;
        maxRequests: number;
    };
    pricing: {
        baseFare: number;
        distanceRate: number;
        timeRate: number;
        surgeAlpha: number;
        maxSurgeMultiplier: number;
        luggageSurcharge: number;
    };
}

export const config: AppConfig = {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    db: {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        name: process.env.DB_NAME || 'airport_pooling',
        user: process.env.DB_USER || 'pooling_user',
        password: process.env.DB_PASSWORD || 'pooling_pass_2024',
        maxConnections: parseInt(process.env.DB_MAX_CONNECTIONS || '50', 10),
    },
    redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
    },
    rateLimit: {
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
        maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
    },
    pricing: {
        baseFare: parseFloat(process.env.BASE_FARE || '50'),
        distanceRate: parseFloat(process.env.DISTANCE_RATE || '15'),
        timeRate: parseFloat(process.env.TIME_RATE || '2'),
        surgeAlpha: parseFloat(process.env.SURGE_ALPHA || '0.5'),
        maxSurgeMultiplier: parseFloat(process.env.MAX_SURGE_MULTIPLIER || '3.0'),
        luggageSurcharge: parseFloat(process.env.LUGGAGE_SURCHARGE || '20'),
    },
};
