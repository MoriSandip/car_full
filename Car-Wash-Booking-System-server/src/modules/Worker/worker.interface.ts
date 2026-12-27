
import mongoose, { HydratedDocument, Model } from 'mongoose';
import { WORKER_STATUS } from './worker.constant';

export type TWorker = {
  _id?: mongoose.Types.ObjectId;
  workerCode?: string;
  name: string;
  email: string;
  companyId?: mongoose.Types.ObjectId;
  societyIds?: mongoose.Types.ObjectId[];
  phone: string;
  password: string;
  status: keyof typeof WORKER_STATUS;
  sessionVersion?: number;
  verificationStatus?: 'Pending' | 'Verified';
  verifiedAt?: Date | null;
  verifiedBy?: mongoose.Types.ObjectId | null;
  address?: string;
  imageUrl?: string;
  isExperienced?: boolean;
  isTrialWorker?: boolean;
  monthlySalary?: number;
  lastActiveAt?: Date | null;
  assignmentLockToken?: string;
  assignmentLockUntil?: Date;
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
