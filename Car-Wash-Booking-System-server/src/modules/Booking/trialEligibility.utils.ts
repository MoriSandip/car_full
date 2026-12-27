import { createHmac } from 'node:crypto';

const getIndiaDateKey = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(date)
    .reduce(
      (key, part) =>
        part.type === 'year'
          ? `${part.value}-`
          : part.type === 'month'
            ? `${key}${part.value}-`
            : part.type === 'day'
              ? `${key}${part.value}`
              : key,
      '',
    );

export const minimumTrialBookingDateKey = (now = new Date()) => {
  const indiaDate = getIndiaDateKey(now);
  const date = new Date(`${indiaDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 4);
  return date.toISOString().slice(0, 10);
};

export const isTrialDateEligible = (
  bookingDate: Date,
  now = new Date(),
) =>
  Number.isFinite(bookingDate.getTime()) &&
  bookingDate.toISOString().slice(0, 10) >= minimumTrialBookingDateKey(now);

export const normalizeTrialPhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    const nationalNumber = digits.slice(2);
    if (/^[6-9]\d{9}$/.test(nationalNumber)) return nationalNumber;
  }
  throw new Error('A valid registered Indian mobile number is required.');
};

export const normalizeTrialVehicleRegistration = (registration: string) => {
  const normalized = registration.replace(/[^a-z0-9]/gi, '').toUpperCase();
  if (normalized.length < 4) {
    throw new Error('A valid vehicle registration number is required.');
  }
  return normalized;
};

export const createTrialIdentityKey = (
  value: string,
  secret: string,
) =>
  createHmac('sha256', secret)
    .update(value)
    .digest('hex');
