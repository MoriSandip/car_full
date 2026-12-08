export const isValidDateKey = (dateKey: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === dateKey
  );
};

export const getMonthDateRange = (month: string) => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) return null;

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  return {
    startDate: `${month}-01`,
    endDate: `${month}-${String(daysInMonth[monthNumber - 1] ?? 31).padStart(2, "0")}`,
  };
};

export const minutesFromClock = (time: string) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export const shiftCoversBooking = (
  startTime: string,
  endTime: string,
  bookingTime: string,
  durationMinutes: number,
) => {
  const shiftStart = minutesFromClock(startTime);
  const shiftEnd = minutesFromClock(endTime);
  const bookingStart = minutesFromClock(bookingTime);
  if (
    shiftStart === null ||
    shiftEnd === null ||
    bookingStart === null ||
    shiftStart === shiftEnd ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1
  ) {
    return false;
  }
  const normalizedShiftEnd =
    shiftEnd < shiftStart ? shiftEnd + 24 * 60 : shiftEnd;
  const normalizedBookingStart =
    bookingStart < shiftStart ? bookingStart + 24 * 60 : bookingStart;
  return (
    shiftStart <= normalizedBookingStart &&
    normalizedBookingStart + durationMinutes <= normalizedShiftEnd
  );
};

export const bookingTimesOverlap = (
  startA: string,
  durationA: number,
  startB: string,
  durationB: number,
  bufferMinutes = 0,
) => {
  const startMinutesA = minutesFromClock(startA);
  const startMinutesB = minutesFromClock(startB);
  if (
    startMinutesA === null ||
    startMinutesB === null ||
    !Number.isInteger(durationA) ||
    !Number.isInteger(durationB) ||
    durationA < 1 ||
    durationB < 1 ||
    !Number.isInteger(bufferMinutes) ||
    bufferMinutes < 0
  ) {
    return true;
  }
  return (
    startMinutesA < startMinutesB + durationB + bufferMinutes &&
    startMinutesB < startMinutesA + durationA + bufferMinutes
  );
};

export type TGeoPoint = {
  latitude: number;
  longitude: number;
};

export type TGeoLocation = {
  latitude?: number | null;
  longitude?: number | null;
};

const isGeoPoint = (
  value: TGeoLocation | null | undefined,
): value is TGeoPoint =>
  value !== null &&
  value !== undefined &&
  typeof value.latitude === "number" &&
  Number.isFinite(value.latitude) &&
  value.latitude >= -90 &&
  value.latitude <= 90 &&
  typeof value.longitude === "number" &&
  Number.isFinite(value.longitude) &&
  value.longitude >= -180 &&
  value.longitude <= 180;

export const estimateTravelBufferMinutes = (
  fromSocietyId: unknown,
  toSocietyId: unknown,
  from: TGeoLocation | null | undefined,
  to: TGeoLocation | null | undefined,
  minimumBufferMinutes = 15,
) => {
  if (
    !Number.isInteger(minimumBufferMinutes) ||
    minimumBufferMinutes < 0
  ) {
    return null;
  }
  if (String(fromSocietyId) === String(toSocietyId)) {
    return minimumBufferMinutes;
  }
  if (!isGeoPoint(from) || !isGeoPoint(to)) return null;

  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = radians(to.latitude - from.latitude);
  const longitudeDifference = radians(to.longitude - from.longitude);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDifference / 2) ** 2;
  const distanceKilometres =
    6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  const estimatedRoadKilometres = distanceKilometres * 1.3;
  const estimatedTravelMinutes = Math.ceil((estimatedRoadKilometres / 20) * 60);

  return Math.max(minimumBufferMinutes, estimatedTravelMinutes);
};

export const isWorkerAvailableForBooking = (
  shift: { startTime: string; endTime: string },
  booking: { bookingTime: string; durationMinutes: number },
  hasApprovedLeave: boolean,
  existingBookings: Array<{
    bookingTime: string;
    durationMinutes?: number | null;
    travelBufferMinutes?: number | null;
  }>,
  bufferMinutes = 0,
) => {
  if (
    hasApprovedLeave ||
    !shiftCoversBooking(
      shift.startTime,
      shift.endTime,
      booking.bookingTime,
      booking.durationMinutes,
    )
  ) {
    return false;
  }

  return existingBookings.every(
    ({ bookingTime, durationMinutes, travelBufferMinutes }) => {
    if (
      typeof durationMinutes !== "number" ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1
    ) {
      return false;
    }

    if (travelBufferMinutes === null) return false;
    const requiredBuffer = travelBufferMinutes ?? bufferMinutes;

    return !bookingTimesOverlap(
      booking.bookingTime,
      booking.durationMinutes,
      bookingTime,
      durationMinutes,
      requiredBuffer,
    );
    },
  );
};
