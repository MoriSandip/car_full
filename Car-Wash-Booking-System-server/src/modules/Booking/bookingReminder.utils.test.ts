import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addOneMonth,
  getIndiaAppointmentTime,
  getNextMonthlyOccurrence,
} from './bookingReminder.utils';

describe('booking reminder date calculations', () => {
  it('converts an India appointment time to UTC correctly', () => {
    const appointment = getIndiaAppointmentTime(
      new Date('2027-01-31T00:00:00.000Z'),
      '09:15',
    );

    assert.equal(appointment.toISOString(), '2027-01-31T03:45:00.000Z');
  });

  it('preserves the original day when a month is shorter', () => {
    const february = addOneMonth(new Date('2027-01-31T00:00:00.000Z'), 31);
    const march = addOneMonth(february, 31);

    assert.equal(february.toISOString(), '2027-02-28T00:00:00.000Z');
    assert.equal(march.toISOString(), '2027-03-31T00:00:00.000Z');
  });

  it('schedules the next monthly prompt at least 24 hours ahead', () => {
    const anchor = new Date('2027-01-31T00:00:00.000Z');
    const justBeforeReminder = getNextMonthlyOccurrence(
      anchor,
      '09:15',
      new Date('2027-02-27T03:44:00.000Z'),
    );
    const atReminderTime = getNextMonthlyOccurrence(
      anchor,
      '09:15',
      new Date('2027-02-27T03:45:00.000Z'),
    );

    assert.equal(justBeforeReminder.toISOString(), '2027-02-28T00:00:00.000Z');
    assert.equal(atReminderTime.toISOString(), '2027-03-31T00:00:00.000Z');
  });

  it('keeps the original month day after a short month', () => {
    const nextOccurrence = getNextMonthlyOccurrence(
      new Date('2027-02-28T00:00:00.000Z'),
      '09:15',
      new Date('2027-03-01T00:00:00.000Z'),
      31,
    );

    assert.equal(nextOccurrence.toISOString(), '2027-03-31T00:00:00.000Z');
  });
});
