import type { Booking } from '@/database/types';

/*
 * Stable booking read model for customer create, list, get, cancel, and the
 * owner list. Dates are startAt and endAt. The vehicle summary is the card
 * fields only: no owner id, registration number, or precise coordinates.
 * amountCharged stays 0.00 until Phase 5 records a captured payment.
 * This mapper does not call a payment provider.
 */
export type BookingVehicleSummary = {
    id: string;
    brand: string;
    model: string;
    vehicleType: string;
    color: string;
};

export type BookingView = {
    id: string;
    customerId: string;
    status: Booking['status'];
    startAt: Date;
    endAt: Date;
    pickupAddress: string | null;
    dropoffAddress: string | null;
    vehicle: BookingVehicleSummary;
    dailyRate: string | null;
    rentalAmount: string;
    extrasAmount: string;
    taxAmount: string;
    taxRate: string | null;
    depositAmount: string;
    totalAmount: string;
    currency: string;
    amountCharged: '0.00';
    paymentDeadlineAt: Date | null;
    cancellationFeeBps: number;
    cancelledAt: Date | null;
    cancelledBy: string | null;
    cancellationReason: string | null;
    createdAt: Date;
    updatedAt: Date;
};

export function toBookingView(
    booking: Booking,
    vehicle: BookingVehicleSummary,
): BookingView {
    return {
        id: booking.id,
        customerId: booking.customerId,
        status: booking.status,
        startAt: booking.startTime,
        endAt: booking.endTime,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: booking.dropoffAddress,
        vehicle: {
            id: vehicle.id,
            brand: vehicle.brand,
            model: vehicle.model,
            vehicleType: vehicle.vehicleType,
            color: vehicle.color,
        },
        dailyRate: booking.dailyRateSnapshot,
        rentalAmount: booking.rentalAmount,
        extrasAmount: booking.extrasAmount,
        taxAmount: booking.taxAmount,
        taxRate: booking.taxRateSnapshot,
        depositAmount: booking.depositAmount,
        totalAmount: booking.totalAmount,
        currency: booking.currency,
        amountCharged: '0.00',
        paymentDeadlineAt: booking.paymentDeadlineAt,
        cancellationFeeBps: booking.cancellationFeeBps,
        cancelledAt: booking.cancelledAt,
        cancelledBy: booking.cancelledBy,
        cancellationReason: booking.cancellationReason,
        createdAt: booking.createdAt,
        updatedAt: booking.updatedAt,
    };
}
