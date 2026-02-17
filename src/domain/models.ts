// Domain Models — Smart Airport Ride Pooling System

/** Geographic coordinate */
export interface Location {
    lat: number;
    lng: number;
}

/** Luggage size categories */
export enum LuggageSize {
    SMALL = 'SMALL',     // backpack / handbag — 1 unit
    MEDIUM = 'MEDIUM',   // carry-on suitcase — 2 units
    LARGE = 'LARGE',     // check-in suitcase — 3 units
}

/** Weight in luggage units per size */
export const LUGGAGE_UNITS: Record<LuggageSize, number> = {
    [LuggageSize.SMALL]: 1,
    [LuggageSize.MEDIUM]: 2,
    [LuggageSize.LARGE]: 3,
};


export enum PassengerStatus {
    WAITING = 'WAITING',
    MATCHED = 'MATCHED',
    IN_RIDE = 'IN_RIDE',
    COMPLETED = 'COMPLETED',
    CANCELLED = 'CANCELLED',
}

export interface Passenger {
    id: string;
    name: string;
    phone: string;
    pickup: Location;
    destination: Location;
    luggageCount: number;
    luggageSize: LuggageSize;
    maxDetourPercent: number;   // e.g. 20 means up to 20 % extra detour
    status: PassengerStatus;
    createdAt: Date;
    updatedAt: Date;
}


export enum CabStatus {
    AVAILABLE = 'AVAILABLE',
    IN_RIDE = 'IN_RIDE',
    OFFLINE = 'OFFLINE',
}

export interface Cab {
    id: string;
    licensePlate: string;
    driverName: string;
    seatCapacity: number;             // total passenger seats (typically 4)
    luggageCapacity: number;          // in luggage units
    currentLocation: Location;
    status: CabStatus;
    createdAt: Date;
    updatedAt: Date;
}


export enum RidePoolStatus {
    FORMING = 'FORMING',             // accepting passengers
    CONFIRMED = 'CONFIRMED',         // pool finalized, cab assigned
    IN_PROGRESS = 'IN_PROGRESS',     // ride underway
    COMPLETED = 'COMPLETED',
    CANCELLED = 'CANCELLED',
}

export interface RouteStop {
    location: Location;
    passengerId: string;
    type: 'PICKUP' | 'DROPOFF';
    order: number;
}

export interface RidePool {
    id: string;
    cabId: string | null;
    status: RidePoolStatus;
    passengers: string[];             // passenger IDs
    route: RouteStop[];
    totalDistance: number;             // km
    estimatedTime: number;            // minutes
    version: number;                  // optimistic locking
    createdAt: Date;
    updatedAt: Date;
}


export enum BookingStatus {
    PENDING = 'PENDING',
    CONFIRMED = 'CONFIRMED',
    CANCELLED = 'CANCELLED',
    COMPLETED = 'COMPLETED',
}

export enum PaymentStatus {
    PENDING = 'PENDING',
    PAID = 'PAID',
    REFUNDED = 'REFUNDED',
}

export interface Booking {
    id: string;
    passengerId: string;
    ridePoolId: string;
    fare: number;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    createdAt: Date;
    updatedAt: Date;
}


export interface PricingResult {
    baseFare: number;
    distanceCharge: number;
    timeCharge: number;
    surgeMultiplier: number;
    poolDiscount: number;             // fraction, e.g. 0.1 = 10 % off
    luggageSurcharge: number;
    totalFare: number;
}
