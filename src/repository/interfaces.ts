// Repository Interfaces — contracts for the data layer

import {
    Passenger,
    PassengerStatus,
    Cab,
    CabStatus,
    RidePool,
    RidePoolStatus,
    Booking,
    BookingStatus,
} from '../domain/models';


export interface CreatePassengerDTO {
    name: string;
    phone: string;
    pickupLat: number;
    pickupLng: number;
    destLat: number;
    destLng: number;
    luggageCount: number;
    luggageSize: string;
    maxDetourPercent: number;
}

export interface IPassengerRepository {
    create(dto: CreatePassengerDTO): Promise<Passenger>;
    findById(id: string): Promise<Passenger | null>;
    findByStatus(status: PassengerStatus): Promise<Passenger[]>;
    updateStatus(id: string, status: PassengerStatus): Promise<Passenger | null>;
    countByStatus(status: PassengerStatus): Promise<number>;
}


export interface CreateCabDTO {
    licensePlate: string;
    driverName: string;
    seatCapacity: number;
    luggageCapacity: number;
    currentLat: number;
    currentLng: number;
}

export interface ICabRepository {
    create(dto: CreateCabDTO): Promise<Cab>;
    findById(id: string): Promise<Cab | null>;
    findAvailable(): Promise<Cab[]>;
    updateStatus(id: string, status: CabStatus): Promise<Cab | null>;
    updateLocation(id: string, lat: number, lng: number): Promise<Cab | null>;
    countByStatus(status: CabStatus): Promise<number>;
}


export interface IRidePoolRepository {
    create(pool: RidePool): Promise<RidePool>;
    findById(id: string): Promise<RidePool | null>;
    findByStatus(status: RidePoolStatus): Promise<RidePool[]>;
    updateStatus(id: string, status: RidePoolStatus, version: number): Promise<RidePool | null>;
    addPassenger(poolId: string, passengerId: string): Promise<void>;
    removePassenger(poolId: string, passengerId: string): Promise<void>;
    getPassengerIds(poolId: string): Promise<string[]>;
    updateRoute(pool: RidePool): Promise<RidePool | null>;
}


export interface CreateBookingDTO {
    passengerId: string;
    ridePoolId: string;
    fare: number;
}

export interface IBookingRepository {
    create(dto: CreateBookingDTO): Promise<Booking>;
    findById(id: string): Promise<Booking | null>;
    findByPassengerId(passengerId: string): Promise<Booking[]>;
    findByRidePoolId(ridePoolId: string): Promise<Booking[]>;
    updateStatus(id: string, status: BookingStatus): Promise<Booking | null>;
}
