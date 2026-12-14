import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterBookableSlots,
  generateOperatingTimeSlots,
} from './bookingAvailability.utils';
import { DEFAULT_APP_SETTINGS } from '../Settings/settings.constants';

const slot = (
  startTime: string,
  endTime = '11:00',
  overrides: { isBooked?: string; isDeleted?: boolean } = {},
) => ({
  _id: startTime,
  date: new Date('2030-07-12T00:00:00.000Z'),
  startTime,
  endTime,
  isBooked: overrides.isBooked ?? 'available',
  isDeleted: overrides.isDeleted,
});

test('bookable slots do not require a scheduled or available worker', () => {
  const slots = filterBookableSlots(
    [slot('10:00'), slot('16:30', '17:30')],
    60,
  );

  assert.deepEqual(
    slots.map(({ startTime }) => startTime),
    ['10:00', '16:30'],
  );
});

test('bookable slots must be available and long enough for the service', () => {
  const slots = filterBookableSlots(
    [
      slot('10:00', '10:30'),
      slot('11:00', '12:00', { isBooked: 'booked' }),
      slot('12:00', '13:00', { isDeleted: true }),
      slot('13:00', '14:00'),
    ],
    60,
  );

  assert.deepEqual(
    slots.map(({ startTime }) => startTime),
    ['13:00'],
  );
});

test('operating-time choices are generated without worker or slot records', () => {
  const operations = {
    ...DEFAULT_APP_SETTINGS.operations,
    businessHours: DEFAULT_APP_SETTINGS.operations.businessHours.map((hours) =>
      hours.dayOfWeek === 1
        ? {
            ...hours,
            opensAt: '10:00',
            closesAt: '12:00',
            secondShift: { opensAt: '14:00', closesAt: '16:00' },
          }
        : hours,
    ),
  };

  assert.deepEqual(
    generateOperatingTimeSlots(operations, ['2030-07-08'], 60).map(
      ({ startTime, endTime }) => [startTime, endTime],
    ),
    [
      ['10:00', '11:00'],
      ['11:00', '12:00'],
      ['14:00', '15:00'],
      ['15:00', '16:00'],
    ],
  );
});

test('operating-time choices omit closed days, holidays, and short service windows', () => {
  const operations = {
    ...DEFAULT_APP_SETTINGS.operations,
    businessHours: DEFAULT_APP_SETTINGS.operations.businessHours.map((hours) =>
      hours.dayOfWeek === 1
        ? { ...hours, opensAt: '10:00', closesAt: '10:30' }
        : { ...hours, isOpen: false },
    ),
    holidays: [{ date: '2030-07-08', label: 'Holiday' }],
  };

  assert.deepEqual(
    generateOperatingTimeSlots(
      operations,
      ['2030-07-08', '2030-07-09'],
      60,
    ),
    [],
  );
});

test('operating-time choices support overnight windows', () => {
  const operations = {
    ...DEFAULT_APP_SETTINGS.operations,
    businessHours: DEFAULT_APP_SETTINGS.operations.businessHours.map((hours) =>
      hours.dayOfWeek === 1
        ? { ...hours, opensAt: '21:00', closesAt: '06:00' }
        : { ...hours, isOpen: false },
    ),
  };

  assert.deepEqual(
    generateOperatingTimeSlots(operations, ['2030-07-08'], 60).map(
      ({ startTime, endTime }) => [startTime, endTime],
    ),
    [
      ['21:00', '22:00'],
      ['22:00', '23:00'],
      ['23:00', '00:00'],
    ],
  );
});
