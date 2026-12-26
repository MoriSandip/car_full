 import httpStatus from 'http-status';
 import { CustomerServices } from './customer.service';
 import catchAsync from '../../app/utils/catchAsync';
 import sendResponse from '../../app/utils/sendResponse';
 import jwt from 'jsonwebtoken';
 import config from '../../app/config';
 import { getPublicApiOrigin } from '../../app/utils/imageStorage';

const registerCustomer = catchAsync(async (req, res) => {
   const customer = await CustomerServices.registerCustomerIntoDB(
     req.body,
     getPublicApiOrigin(req),
   );
  req.activityActor = {
    id: String(customer._id),
    name: customer.name,
    email: customer.email,
    role: 'CUSTOMER',
    companyId: String(customer.companyId ?? ''),
  };

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: 'Customer Registered Successfully',
    data: customer,
  });
});

const customerLogin = catchAsync(async (req, res) => {
  req.activityActor = {
    email: String(req.body.email ?? ''),
    role: 'CUSTOMER',
  };
  const { customer, customerData } =
    await CustomerServices.customerLoginFromDB(req.body.email, req.body.password);
  req.activityActor = {
    id: String(customer._id),
    name: customer.name,
    email: customer.email,
    role: 'CUSTOMER',
    companyId: String(customer.companyId ?? ''),
  };
  const accessToken = jwt.sign(
    {
      sub: String(customer._id),
      role: 'CUSTOMER',
      email: customer.email,
      sessionVersion: Number(customer.sessionVersion ?? 0),
    },
    config.jwt_access_secret as string,
    { expiresIn: '1d' },
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Login successful.',
    data: { accessToken, customer: customerData, role: 'CUSTOMER' },
  });
});

const getMyProfile = catchAsync(async (req, res) => {
  // Assumes your auth middleware sets req.user.sub from the JWT.
  const customerId = String(req.user?.sub ?? '');

  if (!customerId) {
    const error = new Error('Customer authentication required') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.UNAUTHORIZED;
    throw error;
  }

  const customer = await CustomerServices.getMyCustomerProfile(customerId);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Customer Profile Retrieved Successfully',
    data: customer,
  });
});

const updateMyProfile = catchAsync(async (req, res) => {
  const customerId = String(req.user?.sub ?? '');
  if (!customerId) {
    const error = new Error('Customer authentication required') as Error & {
      statusCode?: number;
    };
    error.statusCode = httpStatus.UNAUTHORIZED;
    throw error;
  }

  const customer = await CustomerServices.updateMyCustomerProfile(
    customerId,
    req.body,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Customer profile updated successfully',
    data: customer,
  });

});

const deleteMyAccount = catchAsync(async (req, res) => {
  const customerId = String(req.user?.sub ?? '');
  if (!customerId) {
    throw Object.assign(new Error('Customer authentication required'), { statusCode: httpStatus.UNAUTHORIZED });
  }

  const customer = await CustomerServices.softDeleteMyCustomerAccount(customerId);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Customer account deleted successfully',
    data: customer,
  });
});

const createCustomer = catchAsync(async (req, res) => {
  const customer = await CustomerServices.registerCustomerIntoDB(
    req.body,
    getPublicApiOrigin(req),
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: 'Customer Created Successfully',
    data: customer,
  });
});

const getAllCustomers = catchAsync(async (req, res) => {
  const customers = await CustomerServices.getAllCustomersFromDB(req.query);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Customers Retrieved Successfully',
    data: customers,
  });
});

const getSingleCustomer = catchAsync(async (req, res) => {
  const customer = await CustomerServices.getSingleCustomerFromDB(req.params.id);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Customer Retrieved Successfully',
    data: customer,
  });
});

const updateCustomer = catchAsync(async (req, res) => {
  const customer = await CustomerServices.updateCustomerInDB(
    req.params.id,
    req.body,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Customer Updated Successfully',
    data: customer,
  });
});

const deleteCustomer = catchAsync(async (req, res) => {
  const customer = await CustomerServices.deleteCustomerFromDB(req.params.id);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Customer Deleted Successfully',
    data: customer,
  });
});

export const CustomerControllers = {
  registerCustomer,
  customerLogin,
  getMyProfile,
  updateMyProfile,
  createCustomer,
  getAllCustomers,
  getSingleCustomer,
  updateCustomer,
  deleteCustomer,
  deleteMyAccount,
};