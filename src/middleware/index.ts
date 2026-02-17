// Middleware — Rate Limiter, Error Handler, Request Logger

import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config';
import { DomainError } from '../domain/errors';


export const apiRateLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many requests',
        message: `Rate limit exceeded. Maximum ${config.rateLimit.maxRequests} requests per ${config.rateLimit.windowMs / 1000}s window.`,
    },
});


export function errorHandler(
    err: Error,
    _req: Request,
    res: Response,
    _next: NextFunction,
): void {
    console.error(`[ERROR] ${err.name}: ${err.message}`);

    if (err instanceof DomainError) {
        res.status(err.statusCode).json({
            error: err.name,
            message: err.message,
        });
        return;
    }

    // Unexpected errors
    res.status(500).json({
        error: 'InternalServerError',
        message:
            config.nodeEnv === 'production'
                ? 'An unexpected error occurred'
                : err.message,
    });
}


export function requestLogger(
    req: Request,
    res: Response,
    next: NextFunction,
): void {
    const start = Date.now();

    res.on('finish', () => {
        const duration = Date.now() - start;
        const logLine = `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} → ${res.statusCode} (${duration}ms)`;

        if (res.statusCode >= 400) {
            console.warn(logLine);
        } else {
            console.log(logLine);
        }
    });

    next();
}
