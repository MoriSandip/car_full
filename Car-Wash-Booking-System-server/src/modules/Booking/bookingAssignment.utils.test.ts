import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getWorkerAssignmentResponseDeadline,
  hasWorkerAssignmentResponseExpired,
  getInclusiveUtcDateKeys,
  isDateWithinRanges,
  isWorkerArrivalOverdue,
  filterBookingTimesToWindow,
  selectLeastLoadedWorker,
  selectMonthlyWorkerAssignments,
} from './bookingAssignment.utils';

test('keeps only service start times that fit entirely in the preferred window', () => {
  assert.deepEqual(
    filterBookingTimesToWindow(
      ['06:40', '07:00', '07:20', '09:40', '10:00'],
      '07:00',
      '10:00',
      20,
    ),
    ['07:00', '07:20', '09:40'],
  );
});

test('rejects invalid or reversed preferred windows', () => {
  assert.deepEqual(
    filterBookingTimesToWindow(['07:00'], '10:00', '07:00', 20),
    [],
  );
  assert.deepEqual(
    filterBookingTimesToWindow(['07:00'], 'invalid', '10:00', 20),
    [],
  );
});

test('marks worker arrival overdue only after the 15-minute grace period', () => {
  const scheduledAt = new Date('2026-03-01T10:00:00.000Z');

  assert.equal(
    isWorkerArrivalOverdue(scheduledAt, new Date('2026-03-01T10:14:59.999Z')),
    false,
  );
  assert.equal(
    isWorkerArrivalOverdue(scheduledAt, new Date('2026-03-01T10:15:00.000Z')),
    true,
  );
});

test('caps assignment response time at the booking start', () => {
  const assignedAt = new Date('2026-03-01T10:00:00.000Z');
  const deadline = getWorkerAssignmentResponseDeadline(
    new Date('2026-03-01T10:05:00.000Z'),
    assignedAt,
  );

  assert.equal(deadline.toISOString(), '2026-03-01T10:05:00.000Z');
  assert.equal(
    hasWorkerAssignmentResponseExpired(
      deadline,
      new Date('2026-03-01T10:05:00.000Z'),
    ),
    true,
  );
  assert.equal(
    hasWorkerAssignmentResponseExpired(
      new Date('2026-03-01T10:10:00.000Z'),
      assignedAt,
    ),
    false,
  );
  assert.equal(
    getWorkerAssignmentResponseDeadline(
      new Date('2026-03-01T11:00:00.000Z'),
      assignedAt,
    ).toISOString(),
    '2026-03-01T10:10:00.000Z',
  );
});

test('creates every UTC calendar day in the monthly membership period', () => {
  const dateKeys = getInclusiveUtcDateKeys(
    new Date('2024-02-01T00:00:00.000Z'),
    new Date('2024-02-29T23:59:59.999Z'),
  );

  assert.equal(dateKeys.length, 29);
  assert.equal(dateKeys[0], '2024-02-01');
  assert.equal(dateKeys[28], '2024-02-29');
});

test('matches booking dates against inclusive approved leave ranges', () => {
  const approvedLeave = [{ startDate: '2026-12-19', endDate: '2026-12-20' }];

  assert.equal(isDateWithinRanges('2026-12-19', approvedLeave), true);
  assert.equal(isDateWithinRanges('2026-12-20', approvedLeave), true);
  assert.equal(isDateWithinRanges('2026-12-21', approvedLeave), false);
});

test('selects the least-loaded worker from the society-assigned candidates', () => {
  const workers = [{ _id: 'worker-a' }, { _id: 'worker-b' }];
  const selected = selectLeastLoadedWorker(workers, [
    { _id: 'worker-a', count: 3 },
    { _id: 'worker-b', count: 5 },
  ]);

  assert.equal(selected?._id, 'worker-a');
});

test('assigns a worker even when every candidate already has bookings', () => {
  const workers = [{ _id: 'worker-a' }, { _id: 'worker-b' }];
  const selected = selectLeastLoadedWorker(workers, [
    { _id: 'worker-a', count: 4 },
    { _id: 'worker-b', count: 2 },
  ]);

  assert.equal(selected?._id, 'worker-b');
});

test('returns no worker only when the society has no active candidates', () => {
  assert.equal(selectLeastLoadedWorker([], []), null);
});

test('prefers one available worker for the whole monthly schedule', () => {
  const assignments = selectMonthlyWorkerAssignments([
    {
      dateKey: '2026-03-01',
      fallbackTime: '09:00',
      options: [
        { workerId: 'worker-a', bookingTime: '09:00', load: 3 },
        { workerId: 'worker-b', bookingTime: '10:00', load: 0 },
      ],
    },
    {
      dateKey: '2026-03-02',
      fallbackTime: '09:00',
      options: [
        { workerId: 'worker-a', bookingTime: '09:15', load: 2 },
        { workerId: 'worker-b', bookingTime: '10:30', load: 0 },
      ],
    },
  ]);

  assert.deepEqual(assignments, [
    { dateKey: '2026-03-01', workerId: 'worker-b', bookingTime: '10:00' },
    { dateKey: '2026-03-02', workerId: 'worker-b', bookingTime: '10:30' },
  ]);
});

test('keeps the membership worker when that worker can cover every date', () => {
  const assignments = selectMonthlyWorkerAssignments(
    [
      {
        dateKey: '2026-03-01',
        fallbackTime: '09:00',
        options: [
          { workerId: 'worker-a', bookingTime: '09:00', load: 5 },
          { workerId: 'worker-b', bookingTime: '10:00', load: 0 },
        ],
      },
      {
        dateKey: '2026-03-02',
        fallbackTime: '09:00',
        options: [
          { workerId: 'worker-a', bookingTime: '09:15', load: 5 },
          { workerId: 'worker-b', bookingTime: '10:30', load: 0 },
        ],
      },
    ],
    'worker-a',
  );

  assert.deepEqual(assignments, [
    { dateKey: '2026-03-01', workerId: 'worker-a', bookingTime: '09:00' },
    { dateKey: '2026-03-02', workerId: 'worker-a', bookingTime: '09:15' },
  ]);
});

test('falls back to available workers per date when none covers the full month', () => {
  const assignments = selectMonthlyWorkerAssignments([
    {
      dateKey: '2026-03-01',
      fallbackTime: '09:00',
      options: [{ workerId: 'worker-a', bookingTime: '09:00', load: 1 }],
    },
    {
      dateKey: '2026-03-02',
      fallbackTime: '09:00',
      options: [{ workerId: 'worker-b', bookingTime: '10:00', load: 0 }],
    },
  ]);

  assert.deepEqual(assignments, [
    { dateKey: '2026-03-01', workerId: 'worker-a', bookingTime: '09:00' },
    { dateKey: '2026-03-02', workerId: 'worker-b', bookingTime: '10:00' },
  ]);
});

test('leaves a daily task unassigned when no worker has an available shift', () => {
  const assignments = selectMonthlyWorkerAssignments([
    { dateKey: '2026-03-01', fallbackTime: '08:30', options: [] },
  ]);

  assert.deepEqual(assignments, [
    { dateKey: '2026-03-01', bookingTime: '08:30' },
  ]);
});
