// Domain-specific Error Classes

export class DomainError extends Error {
    public readonly statusCode: number;

    constructor(message: string, statusCode: number = 400) {
        super(message);
        this.name = this.constructor.name;
        this.statusCode = statusCode;
        Object.setPrototypeOf(this, new.target.prototype);
    }
}

export class NotFoundError extends DomainError {
    constructor(entity: string, id: string) {
        super(`${entity} with id '${id}' not found`, 404);
    }
}

export class ConflictError extends DomainError {
    constructor(message: string) {
        super(message, 409);
    }
}

export class ConcurrencyError extends DomainError {
    constructor(entity: string, id: string) {
        super(`Concurrent modification detected on ${entity} '${id}'. Please retry.`, 409);
    }
}

export class CapacityError extends DomainError {
    constructor(message: string) {
        super(message, 422);
    }
}

export class ValidationError extends DomainError {
    constructor(message: string) {
        super(message, 400);
    }
}

export class CancellationError extends DomainError {
    constructor(message: string) {
        super(message, 422);
    }
}
