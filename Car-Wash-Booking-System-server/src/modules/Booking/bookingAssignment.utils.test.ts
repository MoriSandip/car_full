import assert from 'node:assert/strict';
import test from 'node:test';
import { selectLeastLoadedWorker } from './bookingAssignment.utils';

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
