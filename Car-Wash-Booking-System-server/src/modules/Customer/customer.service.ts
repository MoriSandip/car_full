import bcrypt from 'bcrypt';
import httpStatus from 'http-status';
import { Customer } from './customer.model';
import { TCustomer } from './customer.interface';
import mongoose from 'mongoose';
import { ImageUploadService } from '../Upload/imageUpload.service';
import { Company } from '../Company/company.model';
import { currentTenantContext } from '../../app/tenancy/tenantContext';
import { Car } from '../Car/car.model';
import Booking from '../Booking/booking.model';

const societyCustomerFilter = async () => {
  const societyIds = currentTenantContext()?.societyIds;
  if (!societyIds) return undefined;
  const [carCustomerIds, bookingCustomerIds] = await Promise.all([
    Car.distinct('createdBy', {
      societyId: { $in: societyIds },
      createdByRole: 'CUSTOMER',
      isDeleted: false,
    }),
    Booking.distinct('customerId', {
      societyId: { $in: societyIds },
      isDeleted: { $ne: true },
    }),
  ]);
  const customerIds = [...new Set([...carCustomerIds, ...bookingCustomerIds])];
  return { _id: { $in: customerIds } };
};

const registerCustomerIntoDB = async (
  payload: Pick<TCustomer, 'name' | 'email' | 'phone' | 'password' | 'address'> & {
    companyId?: string;
    profileImage?: {
      image: string;
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    };
  },
  publicApiOrigin: string,
) => {
  const email = payload.email.trim().toLowerCase();
  const phone = payload.phone.trim();

  const existingCustomer = await Customer.findOne({
    $or: [{ email }, { phone }],
  });

  if (existingCustomer) {
    const error = new Error(
      existingCustomer.email === email
        ? 'Email is already registered'
        : 'Phone number is already registered',
    ) as Error & { statusCode?: number };

    error.statusCode = httpStatus.CONFLICT;
    throw error;
  }

  const imageUrl = payload.profileImage
    ? (
        await ImageUploadService.uploadImage(
          payload.profileImage.image,
          payload.profileImage.mimeType,
          publicApiOrigin,
        )
      ).url
    : '';
  const tenantCompanyId = currentTenantContext()?.companyId;
  const requestedCompanyId = tenantCompanyId ?? payload.companyId;
  const company = requestedCompanyId
    ? await Company.findOne({
        _id: requestedCompanyId,
        status: 'ACTIVE',
      }).select('_id')
    : await Company.findOne({ isDefault: true, status: 'ACTIVE' }).select('_id');
  if (!company) {
    throw new Error('An active company is required to register this customer.');
  }

  // Role and status are not taken from the public request.
  const customer = await Customer.create({
    name: payload.name.trim(),
    email,
    phone,
    password: payload.password,
    address: payload.address ?? '',
    imageUrl,
    status: 'ACTIVE',
    companyId: company._id,
  });

  const { password: _password, ...customerData } = customer.toObject();
  void _password;

  return customerData;
};

const customerLoginFromDB = async (email: string, password: string) => {
  const customer = await Customer.findOne({
    email: email.trim().toLowerCase(),
  }).select('+password');

  if (!customer) {
    const error = new Error('Invalid email or password') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.UNAUTHORIZED;
    throw error;
  }

  if (customer.status !== 'ACTIVE') {
    const error = new Error('Your account is inactive. Contact Admin.') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.FORBIDDEN;
    throw error;
  }
  const company = await Company.findOne({
    _id: customer.companyId,
    status: 'ACTIVE',
  }).select('_id');
  if (!company) {
    const error = new Error('Your company is inactive. Contact Admin.') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.FORBIDDEN;
    throw error;
  }

  const passwordMatched = await bcrypt.compare(password, customer.password);

  if (!passwordMatched) {
    const error = new Error('Invalid email or password') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.UNAUTHORIZED;
    throw error;
  }

  const { password: _password, ...customerData } = customer.toObject();
  void _password;

  return {
    customer,
    customerData,
  };
};

const getMyCustomerProfile = async (customerId: string) => {
  const customer = await Customer.findById(customerId).select('-password');

  if (!customer) {
    const error = new Error('Customer not found') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.NOT_FOUND;
    throw error;
  }

  return customer;
};

const getAllCustomersFromDB = async (
  query: Record<string, unknown> = {},
) => {
  const societyFilter = await societyCustomerFilter();
  const countFilter: Record<string, unknown> = { ...(societyFilter ?? {}) };
  const filter: Record<string, unknown> = { ...countFilter };
  if (
    typeof query.status === "string" &&
    ["ACTIVE", "INACTIVE", "DELETED"].includes(query.status)
  ) {
    filter.status = query.status;
  } else {
    filter.status = { $ne: "DELETED" };
  }
  if (typeof query.search === "string" && query.search.trim()) {
    const search = query.search.trim();
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
      { address: { $regex: search, $options: "i" } },
      { status: { $regex: search, $options: "i" } },
    ];
  }

  const allowedSortFields = ["name", "email", "phone", "address", "status", "createdAt"];
  const sortBy =
    typeof query.sortBy === "string" && allowedSortFields.includes(query.sortBy)
      ? query.sortBy
      : "createdAt";
  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const page = Math.max(1, Number(query.page) || 1);
  const requestedLimit = Number(query.limit);
  const limit =
    Number.isFinite(requestedLimit) && requestedLimit > 0
      ? Math.min(100, Math.floor(requestedLimit))
      : undefined;
  const sort = { [sortBy]: sortDirection, _id: sortDirection };

  let customersQuery = Customer.find(filter).select("-password").sort(sort);
  if (limit) {
    customersQuery = customersQuery.skip((page - 1) * limit).limit(limit);
  }

  if (!limit) return customersQuery;

  const [customers, total, allTotal, active, inactive] = await Promise.all([
    customersQuery,
    Customer.countDocuments(filter),
    Customer.countDocuments(countFilter),
    Customer.countDocuments({ ...countFilter, status: "ACTIVE" }),
    Customer.countDocuments({ ...countFilter, status: "INACTIVE" }),
  ]);
  return {
    result: customers,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      allTotal,
      active,
      inactive,
    },
  };
};

const getSingleCustomerFromDB = async (id: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error('Invalid customer ID') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.BAD_REQUEST;
    throw error;
  }

  const customer = await Customer.findOne({
    _id: id,
    ...(await societyCustomerFilter()),
  }).select('-password');
  if (!customer) {
    const error = new Error('Customer not found') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.NOT_FOUND;
    throw error;
  }

  return customer;
};

const updateCustomerInDB = async (
  id: string,
  payload: Partial<Omit<TCustomer, 'password'>>,
) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error('Invalid customer ID') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.BAD_REQUEST;
    throw error;
  }

  const customer = await Customer.findOne({
    _id: id,
    ...(await societyCustomerFilter()),
  });
  if (!customer) {
    const error = new Error('Customer not found') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.NOT_FOUND;
    throw error;
  }

  const email = payload.email?.trim().toLowerCase();
  const phone = payload.phone?.trim();
  if (email || phone) {
    const duplicate = await Customer.findOne({
      _id: { $ne: id },
      $or: [
        ...(email ? [{ email }] : []),
        ...(phone ? [{ phone }] : []),
      ],
    });

    if (duplicate) {
      const error = new Error(
        duplicate.email === email
          ? 'Email is already registered'
          : 'Phone number is already registered',
      ) as Error & { statusCode?: number };
      error.statusCode = httpStatus.CONFLICT;
      throw error;
    }
  }

  if (payload.name !== undefined) customer.name = payload.name.trim();
  if (email) customer.email = email;
  if (phone) customer.phone = phone;
  if (payload.address !== undefined) customer.address = payload.address.trim();
  if (payload.imageUrl !== undefined) customer.imageUrl = payload.imageUrl;
  if ("hideOffersAndAds" in payload && payload.hideOffersAndAds !== undefined) {
    customer.hideOffersAndAds = payload.hideOffersAndAds;
  }
  if (payload.status !== undefined) customer.status = payload.status;

  await customer.save();
  return customer;
};

const updateMyCustomerProfile = async (
  id: string,
  payload: Partial<Pick<TCustomer, 'name' | 'email' | 'phone' | 'address' | 'imageUrl'>> & {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
    hideOffersAndAds?: boolean;
  },
) => {
  if (payload.newPassword) {
    if (!payload.currentPassword || payload.newPassword !== payload.confirmPassword) {
      throw Object.assign(new Error('Current password and matching new password are required'), { statusCode: httpStatus.BAD_REQUEST });
    }
    const customer = await Customer.findById(id).select('+password');
    if (!customer) throw Object.assign(new Error('Customer not found'), { statusCode: httpStatus.NOT_FOUND });
    if (!(await bcrypt.compare(payload.currentPassword, customer.password))) {
      throw Object.assign(new Error('Current password is incorrect'), { statusCode: httpStatus.BAD_REQUEST });
    }
    customer.password = payload.newPassword;
    customer.sessionVersion = Number(customer.sessionVersion ?? 0) + 1;
    await customer.save();
  }
  const { currentPassword, newPassword, confirmPassword, ...profilePayload } = payload;
  void currentPassword; void newPassword; void confirmPassword;
  return updateCustomerInDB(id, profilePayload);
};

const softDeleteMyCustomerAccount = async (id: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw Object.assign(new Error('Invalid customer ID'), { statusCode: httpStatus.BAD_REQUEST });
  }

  const customer = await Customer.findOneAndUpdate(
    { _id: id, status: { $ne: 'DELETED' } },
    {
      $set: { status: 'DELETED' },
      $inc: { sessionVersion: 1 },
    },
    { new: true },
  ).select('-password');

  if (!customer) {
    throw Object.assign(new Error('Customer account not found'), { statusCode: httpStatus.NOT_FOUND });
  }

  return customer;
};

const deleteCustomerFromDB = async (id: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error('Invalid customer ID') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.BAD_REQUEST;
    throw error;
  }

  const customer = await Customer.findOneAndUpdate({
    _id: id,
    ...(await societyCustomerFilter()),
  }, {
    $set: {
      status: 'DELETED',
    },
    $inc: { sessionVersion: 1 },
  }, { new: true }).select('-password');
  if (!customer) {
    const error = new Error('Customer not found') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.NOT_FOUND;
    throw error;
  }

  return customer;
};

export const CustomerServices = {
  registerCustomerIntoDB,
  customerLoginFromDB,
  getMyCustomerProfile,
  getAllCustomersFromDB,
  getSingleCustomerFromDB,
  updateCustomerInDB,
  updateMyCustomerProfile,
  softDeleteMyCustomerAccount,
  deleteCustomerFromDB,
};