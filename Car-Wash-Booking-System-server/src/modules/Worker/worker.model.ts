
import bcrypt from 'bcrypt';
import mongoose, { Schema } from 'mongoose';
import { IWorkerModel, TWorker } from './worker.interface';
import { WORKER_STATUS } from './worker.constant';
import { applyTenantScope } from '../../app/tenancy/tenantContext';

const workerSchema = new Schema<TWorker, IWorkerModel>(
  {
    workerCode: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    societyIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Society' }],
      default: [],
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    status: {
      type: String,
      enum: Object.values(WORKER_STATUS),
      default: WORKER_STATUS.ACTIVE,
    },
    sessionVersion: {
      type: Number,
      min: 0,
      default: 0,
    },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Verified'],
      default: 'Verified',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    address: {
      type: String,
      trim: true,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    isExperienced: {
      type: Boolean,
      default: false,
    },
    isTrialWorker: {
      type: Boolean,
      default: false,
    },
    monthlySalary: {
      type: Number,
      min: 0,
      default: 0,
    },
    lastActiveAt: {
      type: Date,
      default: null,
    },
    assignmentLockToken: {
      type: String,
      select: false,
    },
    assignmentLockUntil: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
  },
);

applyTenantScope(workerSchema, {
  societyIdsField: 'societyIds',
  includeUnassignedSocietyIds: true,
});

workerSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

workerSchema.statics.isWorkerExistsByEmail = async function (
  email: string,
) {
  return this.findOne({ email: email.toLowerCase() }).select('+password');
};

workerSchema.statics.isPasswordMatched = async function (
  plainTextPassword: string,
  hashedPassword: string,
) {
  return bcrypt.compare(plainTextPassword, hashedPassword);
};

export const Worker = mongoose.model<TWorker, IWorkerModel>(
  'Worker',
  workerSchema,
);
