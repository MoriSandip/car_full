import express from 'express';
import { USER_ROLE } from '../Auth/auth.constant';
import { SlotControllers } from './slote.controller';
import { optionalCompanyAuth } from '../../app/middlewares/publicCompanyContext';

const route = express.Router();

route.get(
  '/availability',
  optionalCompanyAuth(USER_ROLE.admin, 'CUSTOMER'),
  SlotControllers.getAvailableSlots,
);

export const slotRoutes = route;
