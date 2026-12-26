import { Router } from 'express';
import auth from '../../app/middlewares/auth';
import validateRequest from '../../app/middlewares/validateRequest';
import { NotificationController } from './notification.controller';
import { NotificationValidation } from './notification.validation';

const router = Router();
const authenticatedRoles = ['admin', 'superadmin', 'CUSTOMER', 'WORKER'];

router.post(
  '/devices',
  auth(...authenticatedRoles),
  validateRequest(NotificationValidation.deviceTokenSchema),
  NotificationController.registerDevice,
);
router.delete(
  '/devices',
  auth(...authenticatedRoles),
  NotificationController.unregisterDevice,
);
router.get(
  '/',
  auth(...authenticatedRoles),
  validateRequest(NotificationValidation.listSchema),
  NotificationController.list,
);
router.patch(
  '/read-all',
  auth(...authenticatedRoles),
  NotificationController.markAllRead,
);
router.post(
  '/announcements',
  auth('admin', 'superadmin'),
  NotificationController.createAnnouncement,
);
router.get(
  '/announcements',
  auth('admin', 'superadmin'),
  NotificationController.listAnnouncements,
);
router.patch(
  '/:id/read',
  auth(...authenticatedRoles),
  validateRequest(NotificationValidation.markReadSchema),
  NotificationController.markRead,
);

export const NotificationRoutes = router;
