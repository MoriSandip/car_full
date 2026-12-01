import express from 'express';
import validateRequest from '../../app/middlewares/validateRequest';
import { SlotsValidation } from './slote.validation';
import { SlotControllers } from './slote.controller';
import auth from '../../app/middlewares/auth';
import { optionalCompanyAuth } from '../../app/middlewares/publicCompanyContext';
import { USER_ROLE } from '../Auth/auth.constant';

const route = express.Router();

route.post(
  '/',
  auth(USER_ROLE.admin),
  validateRequest(SlotsValidation.slotValidationSchema),
  SlotControllers.createSlots,
);
route.post(
  '/wash-services',
  auth(USER_ROLE.admin),
  validateRequest(SlotsValidation.washServiceSlotValidationSchema),
  SlotControllers.createWashServiceSlots,
);
route.put('/:id', auth(USER_ROLE.admin), SlotControllers.getUpdateSlots);
route.get(
  '/availability',
  optionalCompanyAuth(USER_ROLE.admin, 'CUSTOMER'),
  SlotControllers.getAvailableSlots,
);

export const slotRoutes = route;
