import type { AppSettings } from '../Settings/settings.constants';

export type TAvailableSlot = {
  _id: unknown;
  date: Date;
  startTime: string;
  endTime: string;
  isBooked: string;
  isDeleted?: boolean;
  isVirtual?: boolean;
};

export const isWithinSingleWashAdvanceWindow = (
  bookingDate: Date,
  now = new Date(),
) => {
  if (
    Number.isNaN(bookingDate.getTime()) ||
    Number.isNaN(now.getTime())
  ) {
    return false;
  }

  const indiaDateKey = (date: Date) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const part = (type: 'year' | 'month' | 'day') =>
      parts.find((item) => item.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  };
  const todayKey = indiaDateKey(now);
  const latestDate = new Date(`${todayKey}T00:00:00.000Z`);
  latestDate.setUTCDate(latestDate.getUTCDate() + 3);
  const bookingDateKey = bookingDate.toISOString().slice(0, 10);

  return (
    bookingDateKey >= todayKey &&
    bookingDateKey <= latestDate.toISOString().slice(0, 10)
  );
};

const minutesFromClock = (time: string) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const clockFromMinutes = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(
    minutes % 60,
  ).padStart(2, '0')}`;

export const generateOperatingTimeSlots = (
  operations: AppSettings['operations'],
  dateKeys: string[],
  serviceDurationMinutes: number,
) => {
  if (!Number.isInteger(serviceDurationMinutes) || serviceDurationMinutes < 1) {
    return [];
  }

  const slots: {
    date: Date;
    startTime: string;
    endTime: string;
  }[] = [];

  for (const dateKey of dateKeys) {
    const date = new Date(`${dateKey}T00:00:00.000Z`);
    const dayOfWeek = date.getUTCDay();
    const hours = operations.businessHours.find(
      (entry) => entry.dayOfWeek === dayOfWeek,
    );
    if (!hours?.isOpen || operations.holidays.some((holiday) => holiday.date === dateKey)) {
      continue;
    }

    const shifts = [
      { opensAt: hours.opensAt, closesAt: hours.closesAt },
      ...(hours.secondShift ? [hours.secondShift] : []),
    ];

    for (const shift of shifts) {
      const opensAt = minutesFromClock(shift.opensAt);
      const closesAtValue = minutesFromClock(shift.closesAt);
      const closesAt =
        opensAt !== null &&
        closesAtValue !== null &&
        closesAtValue <= opensAt
          ? closesAtValue + 24 * 60
          : closesAtValue;
      if (opensAt === null || closesAt === null) continue;

      for (
        let start = opensAt;
        start < 24 * 60 && start + serviceDurationMinutes <= closesAt;
        start += serviceDurationMinutes
      ) {
        slots.push({
          date,
          startTime: clockFromMinutes(start),
          endTime: clockFromMinutes(
            (start + serviceDurationMinutes) % (24 * 60),
          ),
        });
      }
    }
  }

  return slots;
};

export const filterBookableSlots = (
  slots: TAvailableSlot[],
  serviceDurationMinutes: number,
) => {
  if (!Number.isInteger(serviceDurationMinutes) || serviceDurationMinutes < 1) {
    return [];
  }

  return slots.filter((slot) => {
    if (slot.isBooked !== 'available' || slot.isDeleted) return false;
    const start = minutesFromClock(slot.startTime);
    const end = minutesFromClock(slot.endTime);
    return start !== null && end !== null && end - start >= serviceDurationMinutes;
  });
};
