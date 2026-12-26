import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { getWorkerCashTransactionFilter } from './workerCashTransactions.utils';

test('worker cash transaction filter selects only transactions recorded by that worker', () => {
  const workerId = new Types.ObjectId();

  assert.deepEqual(getWorkerCashTransactionFilter(workerId), {
    provider: 'Cash',
    recordedByWorker: workerId,
  });
});
