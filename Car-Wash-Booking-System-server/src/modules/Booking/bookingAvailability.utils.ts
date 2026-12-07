import {
  estimateTravelBufferMinutes,
  isWorkerAvailableForBooking,
} from '../Worker/workerShift.utils';

export type TAvailableSlot = {
  _id: unknown;
  date: Date;
  startTime: string;
  endTime: string;
  isBooked: string;
  isDeleted?: boolean;
};

export type TAvailabilityWorker = {
  _id: unknown;
};

export type TAvailabilityShift = {
  workerId: unknown;
  shiftDate: string;
  startTime: string;
  endTime: string;
};

export type TAvailabilityLeave = {
  workerId: unknown;
  startDate: string;
  endDate: string;
};

export type TAvailabilityBooking = {
  workerId?: unknown;
  societyId: unknown;
  bookingDate: Date;
  bookingTime: string;
  serviceDurationSnapshot?: number | null;
};

export type TAvailabilityLocation = {
  latitude?: number | null;
  longitude?: number | null;
};

const minutesFromClock = (time: string) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const dateKey = (date: Date) => date.toISOString().slice(0, 10);

export const filterSlotsByWorkerAvailability = ({
  slots,
  workers,
  shifts,
  leaves,
  bookings,
  societyId,
  societyLocations = new Map<string, TAvailabilityLocation>(),
  serviceDurationMinutes,
  bufferMinutes = 15,
}: {
  slots: TAvailableSlot[];
  workers: TAvailabilityWorker[];
  shifts: TAvailabilityShift[];
  leaves: TAvailabilityLeave[];
  bookings: TAvailabilityBooking[];
  societyId: string;
  societyLocations?: Map<string, TAvailabilityLocation>;
  serviceDurationMinutes: number;
  bufferMinutes?: number;
}) => {
  if (
    !workers.length ||
    !Number.isInteger(serviceDurationMinutes) ||
    serviceDurationMinutes < 1
  ) {
    return [];
  }

  const shiftByWorkerAndDate = new Map(
    shifts.map((shift) => [
      `${String(shift.workerId)}:${shift.shiftDate}`,
      shift,
    ]),
  );
  const bookingsByWorkerAndDate = new Map<string, TAvailabilityBooking[]>();

  for (const booking of bookings) {
    if (booking.workerId === undefined || booking.workerId === null) continue;
    const key = `${String(booking.workerId)}:${dateKey(booking.bookingDate)}`;
    const workerBookings = bookingsByWorkerAndDate.get(key) ?? [];
    workerBookings.push(booking);
    bookingsByWorkerAndDate.set(key, workerBookings);
  }

  return slots.filter((slot) => {
    if (slot.isBooked !== 'available' || slot.isDeleted) return false;
    const slotDuration =
      (minutesFromClock(slot.endTime) ?? 0) -
      (minutesFromClock(slot.startTime) ?? 0);
    if (slotDuration < serviceDurationMinutes) return false;

    const slotDate = dateKey(slot.date);
    return workers.some((worker) => {
      const workerId = String(worker._id);
      if (
        leaves.some(
          (leave) =>
            String(leave.workerId) === workerId &&
            leave.startDate <= slotDate &&
            leave.endDate >= slotDate,
        )
      ) {
        return false;
      }

      const shift = shiftByWorkerAndDate.get(`${workerId}:${slotDate}`);
      if (!shift) return false;

      const workerBookings =
        bookingsByWorkerAndDate.get(`${workerId}:${slotDate}`) ?? [];
      const currentLocation = societyLocations.get(societyId);

      return isWorkerAvailableForBooking(
        shift,
        {
          bookingTime: slot.startTime,
          durationMinutes: serviceDurationMinutes,
        },
        false,
        workerBookings.map((booking) => ({
          bookingTime: booking.bookingTime,
          durationMinutes: booking.serviceDurationSnapshot,
          travelBufferMinutes: estimateTravelBufferMinutes(
            societyId,
            booking.societyId,
            currentLocation,
            societyLocations.get(String(booking.societyId)),
            bufferMinutes,
          ),
        })),
        bufferMinutes,
      );
    });
  });
};
