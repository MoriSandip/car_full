import { Schema, model } from 'mongoose';
import { TUser } from './auth.interface';
import bcrypt from 'bcrypt';
import config from '../../app/config';
import { applyTenantScope } from '../../app/tenancy/tenantContext';
const userSchema = new Schema<TUser>(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
      select: 0,
    },
    phone: {
      type: String,
      required: true,
    },
    imageUrl: {
      type: String,
    },
    role: {
      type: String,
      enum: ['admin', 'superadmin', 'user', 'worker'],
      default: 'user',
    },
    adminRoleId: {
      type: Schema.Types.ObjectId,
      ref: 'AdminRole',
      default: null,
    },
    societyIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Society' }],
      default: [],
    },
    
    isDeleted: {
      type: Boolean,
      default: false,
    },
    userStatus: {
      type: String,
      default: 'in-progress',
    },
    sessionVersion: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  {
    timestamps: true,
  },
);

applyTenantScope(userSchema);

userSchema.pre('validate', function (next) {
  if (this.role !== 'superadmin' && this.role !== 'admin' && !this.imageUrl) {
    this.invalidate('imageUrl', 'Path `imageUrl` is required.');
  }
  next();
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
    return;
  }

  this.password = await bcrypt.hash(
    this.password,
    Number(config.bcrypt_salt_rounds),
  );
  next();
});

userSchema.post('save', function (doc, next) {
  doc.password = '';
  next();
});

export const User = model<TUser>('User', userSchema);
