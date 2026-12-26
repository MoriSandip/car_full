import {getNotificationRoute} from '../app/notifications/navigation';

describe('notification navigation', () => {
  it.each([
    ['CUSTOMER', 'booking', 'CustomerBookings'],
    ['WORKER', 'booking', 'WorkerJobs'],
    ['CUSTOMER', 'payment', 'CustomerTransactions'],
    ['WORKER', 'payment', 'WorkerCashTransactions'],
    ['CUSTOMER', 'complaint', 'CustomerSupport'],
    ['WORKER', 'leave', 'WorkerLeavePayroll'],
    ['WORKER', 'payroll', 'WorkerPayslips'],
    ['ADMIN', 'booking', 'NotificationScreen'],
    ['CUSTOMER', 'unknown', 'NotificationScreen'],
  ] as const)(
    'routes %s notification type %s to %s',
    (role, type, route) => {
      expect(getNotificationRoute(role, type)).toBe(route);
    },
  );
});
