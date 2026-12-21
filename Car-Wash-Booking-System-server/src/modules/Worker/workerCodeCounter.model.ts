import {model, Schema} from 'mongoose';

interface IWorkerCodeCounter {
  key: string;
  sequence: number;
}

const workerCodeCounterSchema = new Schema<IWorkerCodeCounter>(
  {
    key: {type: String, required: true, unique: true},
    sequence: {type: Number, required: true, min: 1, max: 9999},
  },
  {timestamps: true},
);

export const WorkerCodeCounter = model<IWorkerCodeCounter>(
  'WorkerCodeCounter',
  workerCodeCounterSchema,
);
