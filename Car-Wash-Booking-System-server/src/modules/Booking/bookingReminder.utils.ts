const reminderLeadMs = 24 * 60 * 60 * 1000;
const indiaOffsetMs = 5.5 * 60 * 60 * 1000;

export const getIndiaAppointmentTime = (date: Date, time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      hours,
      minutes,
    ) - indiaOffsetMs,
  );
};

export const getDateOnly = (date: Date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );

export const addOneMonth = (date: Date, dayOfMonth = date.getUTCDate()) => {
  const nextMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1),
  );
  const lastDay = new Date(
    Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      nextMonth.getUTCFullYear(),
      nextMonth.getUTCMonth(),
      Math.min(dayOfMonth, lastDay),
    ),
  );
};

export const getNextMonthlyOccurrence = (
  anchorDate: Date,
  bookingTime: string,
  now: Date,
  dayOfMonth = anchorDate.getUTCDate(),
) => {
  let nextOccurrenceDate = addOneMonth(getDateOnly(anchorDate), dayOfMonth);
  while (
    getIndiaAppointmentTime(nextOccurrenceDate, bookingTime).getTime() -
      reminderLeadMs <=
    now.getTime()
  ) {
    nextOccurrenceDate = addOneMonth(nextOccurrenceDate, dayOfMonth);
  }
  return nextOccurrenceDate;
};
