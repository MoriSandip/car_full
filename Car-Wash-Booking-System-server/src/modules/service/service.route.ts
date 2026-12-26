import express from 'express';
import validateRequest from '../../app/middlewares/validateRequest';
import { ServiceValidation } from './service.validation';
import { ServiceControllers } from './service.controller';
import auth from '../../app/middlewares/auth';
import { optionalCompanyAuth } from '../../app/middlewares/publicCompanyContext';
import { USER_ROLE } from '../Auth/auth.constant';
const route = express.Router();

route.post(
  '/',
  auth(USER_ROLE.admin),
  validateRequest(ServiceValidation.serviceSchema),
  ServiceControllers.createService,
);
route.get('/', optionalCompanyAuth(USER_ROLE.admin, 'CUSTOMER'), ServiceControllers.getAllService);
route.get('/:id', optionalCompanyAuth(USER_ROLE.admin, 'CUSTOMER'), ServiceControllers.getSingleService);
route.delete('/:id', auth(USER_ROLE.admin), ServiceControllers.deleteService);
route.put(
  '/:id',
  auth(USER_ROLE.admin),
  validateRequest(ServiceValidation.updateServiceSchema),
  ServiceControllers.updateService,
);

export const serviceRoute = route;
