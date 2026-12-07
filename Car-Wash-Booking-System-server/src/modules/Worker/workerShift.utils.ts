export const isValidDateKey = (dateKey: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === dateKey
  );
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
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1
  ) {
    return false;
  }
  return (
    shiftStart <= bookingStart && bookingStart + durationMinutes <= shiftEnd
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

export const isWorkerAvailableForBooking = (
  shift: { startTime: string; endTime: string },
  booking: { bookingTime: string; durationMinutes: number },
  hasApprovedLeave: boolean,
  existingBookings: Array<{
    bookingTime: string;
    durationMinutes?: number | null;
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

  return existingBookings.every(({ bookingTime, durationMinutes }) => {
    if (
      typeof durationMinutes !== "number" ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1
    ) {
      return false;
    }

    return !bookingTimesOverlap(
      booking.bookingTime,
      booking.durationMinutes,
      bookingTime,
      durationMinutes,
      bufferMinutes,
    );
  });
};
