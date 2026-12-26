import { Types } from 'mongoose';

export const getWorkerCashTransactionFilter = (
  workerId: Types.ObjectId,
) => ({
  provider: 'Cash',
  recordedByWorker: workerId,
});
