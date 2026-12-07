
import mongoose, { HydratedDocument, Model } from 'mongoose';
import { WORKER_STATUS } from './worker.constant';

export type TWorker = {
  _id?: mongoose.Types.ObjectId;
  name: string;
  email: string;
  companyId?: mongoose.Types.ObjectId;
  societyIds?: mongoose.Types.ObjectId[];
  phone: string;
  password: string;
  status: keyof typeof WORKER_STATUS;
  address?: string;
  imageUrl?: string;
  isExperienced?: boolean;
  monthlySalary?: number;
  lastActiveAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};

export interface IWorkerModel extends Model<TWorker> {
  isWorkerExistsByEmail(email: string): Promise<HydratedDocument<TWorker> | null>;
  isPasswordMatched(
    plainTextPassword: string,
    hashedPassword: string,
  ): Promise<boolean>;
}
