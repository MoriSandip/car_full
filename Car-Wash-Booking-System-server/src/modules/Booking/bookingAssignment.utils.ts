type WorkerCandidate = {
  _id: unknown;
};

type WorkerBookingLoad = {
  _id: unknown;
  count: number;
};

export type TMonthlyWorkerOption = {
  workerId: string;
  bookingTime: string;
  load: number;
};

export type TMonthlyDateOptions = {
  dateKey: string;
  fallbackTime: string;
  options: TMonthlyWorkerOption[];
};

export type TMonthlyWorkerAssignment = {
  dateKey: string;
  workerId?: string;
  bookingTime: string;
};

export type TDateRange = {
  startDate: string;
  endDate: string;
};

export const WORKER_ASSIGNMENT_RESPONSE_WINDOW_MS = 10 * 60 * 1000;
export const WORKER_ARRIVAL_GRACE_PERIOD_MS = 15 * 60 * 1000;

const minutesFromClock = (time: string) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export const filterBookingTimesToWindow = (
  times: string[],
  preferredStart: string,
  preferredEnd: string,
  durationMinutes: number,
) => {
  const start = minutesFromClock(preferredStart);
  const end = minutesFromClock(preferredEnd);
  if (
    start === null ||
    end === null ||
    start >= end ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1
  ) {
    return [];
  }

  return times.filter((time) => {
    const bookingStart = minutesFromClock(time);
    return (
      bookingStart !== null &&
      bookingStart >= start &&
      bookingStart + durationMinutes <= end
    );
  });
};

export const isWorkerArrivalOverdue = (scheduledAt: Date, now: Date) =>
  scheduledAt.getTime() + WORKER_ARRIVAL_GRACE_PERIOD_MS <= now.getTime();

export const getWorkerAssignmentResponseDeadline = (
  scheduledAt: Date,
  assignedAt: Date,
  responseWindowMs = WORKER_ASSIGNMENT_RESPONSE_WINDOW_MS,
) =>
  new Date(
    Math.min(scheduledAt.getTime(), assignedAt.getTime() + responseWindowMs),
  );

export const hasWorkerAssignmentResponseExpired = (
  deadline: Date | null | undefined,
  now: Date,
) => Boolean(deadline && deadline.getTime() <= now.getTime());

export const getInclusiveUtcDateKeys = (startDate: Date, endDate: Date) => {
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate < startDate
  ) {
    return [];
  }
  const cursor = new Date(startDate);
  cursor.setUTCHours(0, 0, 0, 0);
  const lastDate = new Date(endDate);
  lastDate.setUTCHours(0, 0, 0, 0);
  const dateKeys: string[] = [];
  while (cursor <= lastDate) {
    dateKeys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dateKeys;
};

export const isDateWithinRanges = (
  dateKey: string,
  ranges: TDateRange[],
) =>
  ranges.some(
    ({ startDate, endDate }) => startDate <= dateKey && dateKey <= endDate,
  );

export const selectLeastLoadedWorker = <T extends WorkerCandidate>(
  workers: T[],
  loads: WorkerBookingLoad[],
): T | null => {
  if (workers.length === 0) return null;

  const loadByWorker = new Map(
    loads.map((row) => [String(row._id), Number(row.count)]),
  );
  return [...workers].sort(
    (left, right) =>
      (loadByWorker.get(String(left._id)) ?? 0) -
        (loadByWorker.get(String(right._id)) ?? 0) ||
      String(left._id).localeCompare(String(right._id)),
  )[0];
};

export const selectMonthlyWorkerAssignments = (
  dates: TMonthlyDateOptions[],
  preferredWorkerId?: string,
): TMonthlyWorkerAssignment[] => {
  if (!dates.length) return [];

  const firstDateWorkerIds = new Set(
    dates[0].options.map((option) => option.workerId),
  );
  const commonOptions = [...firstDateWorkerIds]
    .map((workerId) => {
      const dateOptions = dates.map((date) =>
        date.options.find((option) => option.workerId === workerId),
      );
      if (dateOptions.some((option) => !option)) return null;
      return {
        workerId,
        load: dateOptions.reduce(
          (total, option) => total + (option?.load ?? 0),
          0,
        ),
      };
    })
    .filter(
      (option): option is { workerId: string; load: number } => option !== null,
    )
    .sort(
      (left, right) =>
        left.load - right.load || left.workerId.localeCompare(right.workerId),
    );
  const sameWorker =
    commonOptions.find((option) => option.workerId === preferredWorkerId) ??
    commonOptions[0];

  return dates.map((date) => {
    const option =
      (sameWorker
        ? date.options.find(
            (candidate) => candidate.workerId === sameWorker.workerId,
          )
        : undefined) ??
      date.options
        .slice()
        .sort(
          (left, right) =>
            left.load - right.load ||
            left.workerId.localeCompare(right.workerId),
        )[0];
    return {
      dateKey: date.dateKey,
      ...(option ? { workerId: option.workerId } : {}),
      bookingTime: option?.bookingTime ?? date.fallbackTime,
    };
  });
};
