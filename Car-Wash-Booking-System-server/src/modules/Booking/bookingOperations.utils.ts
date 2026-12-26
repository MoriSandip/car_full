import type { AppSettings } from "../Settings/settings.constants";

type TOperations = AppSettings["operations"];

const minutesFromClock = (time: string) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

export const getBookingOperationsBlockReason = (
  operations: TOperations,
  bookingDate: Date,
  bookingTime: string,
  serviceDurationMinutes: number,
  requiresWater: boolean,
  allowOutsideOperatingHours = false,
) => {
  if (operations.bookingSuspended) {
    return operations.suspensionReason || "Bookings are temporarily suspended.";
  }
  if (operations.weatherPause) {
    return operations.weatherMessage || "Bookings are paused due to severe weather.";
  }
  if (!operations.equipmentAvailable) {
    return "Bookings are paused while essential equipment is under maintenance.";
  }
  if (!operations.waterAvailable && requiresWater) {
    return "Water is temporarily unavailable. Choose a waterless service.";
  }

  const dateKey = bookingDate.toISOString().slice(0, 10);
  const holiday = operations.holidays.find((entry) => entry.date === dateKey);
  if (holiday) return `${holiday.label} - bookings are closed for this date.`;

  const start = minutesFromClock(bookingTime);
  if (start === null) {
    return "The selected location is closed at this time.";
  }
  if (allowOutsideOperatingHours) return null;

  const dayOfWeek = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
  const hours = operations.businessHours.find(
    (entry) => entry.dayOfWeek === dayOfWeek,
  );
  if (!hours?.isOpen) {
    return "The selected location is closed at this time.";
  }
  const shifts = [
    { opensAt: hours.opensAt, closesAt: hours.closesAt },
    ...(hours.secondShift ? [hours.secondShift] : []),
  ];
  const fitsOperatingShift = shifts.some((shift) => {
    const opensAt = minutesFromClock(shift.opensAt);
    const closesAtValue = minutesFromClock(shift.closesAt);
    const closesAt =
      opensAt !== null &&
      closesAtValue !== null &&
      closesAtValue <= opensAt
        ? closesAtValue + 24 * 60
        : closesAtValue;
    return (
      opensAt !== null &&
      closesAt !== null &&
      start >= opensAt &&
      start + serviceDurationMinutes <= closesAt
    );
  });
  if (!fitsOperatingShift) {
    return "The service must fit within this location's operating hours.";
  }
  return null;
};

export const getLocationServicePrice = (
  basePrice: number,
  serviceId: string,
  operations: TOperations,
) =>
  operations.servicePriceOverrides.find(
    (override) => override.serviceId === serviceId,
  )?.price ?? basePrice;
