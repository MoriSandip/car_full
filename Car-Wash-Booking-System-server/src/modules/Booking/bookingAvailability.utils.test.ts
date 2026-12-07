import assert from 'node:assert/strict';
import test from 'node:test';
import { filterSlotsByWorkerAvailability } from './bookingAvailability.utils';

const slot = (startTime: string, endTime = '11:00') => ({
  _id: startTime,
  date: new Date('2030-07-12T00:00:00.000Z'),
  startTime,
  endTime,
  isBooked: 'available',
});

const worker = { _id: 'worker-1' };
const shift = {
  workerId: worker._id,
  shiftDate: '2030-07-12',
  startTime: '09:00',
  endTime: '17:00',
};
const input = {
  workers: [worker],
  shifts: [shift],
  leaves: [],
  bookings: [],
  societyId: 'society-1',
  serviceDurationMinutes: 60,
};

test('only returns slots covered by an available worker shift', () => {
  const available = filterSlotsByWorkerAvailability({
    ...input,
    slots: [slot('10:00'), slot('16:30')],
  });

  assert.deepEqual(
    available.map(({ startTime }) => startTime),
    ['10:00'],
  );
});

test('excludes workers on leave, occupied by an overlapping job, or booked at another society', () => {
  const onLeave = filterSlotsByWorkerAvailability({
    ...input,
    leaves: [
      {
        workerId: worker._id,
        startDate: '2030-07-12',
        endDate: '2030-07-12',
      },
    ],
    slots: [slot('09:59')],
  });
  const overlapping = filterSlotsByWorkerAvailability({
    ...input,
    bookings: [
      {
        workerId: worker._id,
        societyId: input.societyId,
        bookingDate: new Date('2030-07-12T00:00:00.000Z'),
        bookingTime: '09:00',
        serviceDurationSnapshot: 60,
      },
    ],
    slots: [slot('09:59')],
  });
  const otherSociety = filterSlotsByWorkerAvailability({
    ...input,
    bookings: [
      {
        workerId: worker._id,
        societyId: 'society-2',
        bookingDate: new Date('2030-07-12T00:00:00.000Z'),
        bookingTime: '09:00',
        serviceDurationSnapshot: 60,
      },
    ],
    slots: [slot('09:59')],
  });

  assert.equal(onLeave.length, 0);
  assert.equal(overlapping.length, 0);
  assert.equal(otherSociety.length, 0);
});

test('respects service duration and the configured handoff buffer', () => {
  const tooShort = filterSlotsByWorkerAvailability({
    ...input,
    slots: [slot('10:00', '10:30')],
  });
  const withinBuffer = filterSlotsByWorkerAvailability({
    ...input,
    bookings: [
      {
        workerId: worker._id,
        societyId: input.societyId,
        bookingDate: new Date('2030-07-12T00:00:00.000Z'),
        bookingTime: '09:00',
        serviceDurationSnapshot: 45,
      },
    ],
    slots: [slot('09:59')],
  });
  const enoughBuffer = filterSlotsByWorkerAvailability({
    ...input,
    bookings: [
      {
        workerId: worker._id,
        societyId: input.societyId,
        bookingDate: new Date('2030-07-12T00:00:00.000Z'),
        bookingTime: '09:00',
        serviceDurationSnapshot: 45,
      },
    ],
    slots: [slot('10:00')],
    bufferMinutes: 14,
  });

  assert.equal(tooShort.length, 0);
  assert.equal(withinBuffer.length, 0);
  assert.equal(enoughBuffer.length, 1);
});

test('reserves estimated travel time between society locations', () => {
  const locations = new Map([
    ['society-1', {latitude: 19, longitude: 72}],
    ['society-2', {latitude: 19.07, longitude: 72}],
  ]);
  const available = filterSlotsByWorkerAvailability({
    ...input,
    bookings: [
      {
        workerId: worker._id,
        societyId: 'society-2',
        bookingDate: new Date('2030-07-12T00:00:00.000Z'),
        bookingTime: '10:00',
        serviceDurationSnapshot: 60,
      },
    ],
    societyLocations: locations,
    slots: [slot('11:30', '12:30'), slot('11:45', '12:45')],
  });

  assert.deepEqual(
    available.map(({startTime}) => startTime),
    ['11:45'],
  );
});
