import mongoose from 'mongoose';
import { CUSTOMER_STATUS } from './customer.constant';

export type TCustomer = {
  _id?: mongoose.Types.ObjectId;
  companyId?: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  password: string;
  status: keyof typeof CUSTOMER_STATUS;
  referralCode?: string;
  hideOffersAndAds?: boolean;
  address?: string;
  imageUrl?: string;
  createdAt?: Date;
  updatedAt?: Date;
};