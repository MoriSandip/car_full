import {getNotificationDestination} from '../app/notifications/navigation';

describe('notification navigation', () => {
  it.each([
    ['CUSTOMER', 'booking', {name: 'CustomerBookings'}],
    [
      'WORKER',
      'booking',
      {name: 'WorkerMain', params: {screen: 'WorkerJobs'}},
    ],
    ['CUSTOMER', 'payment', {name: 'CustomerTransactions'}],
    ['WORKER', 'payment', {name: 'WorkerCashTransactions'}],
    ['CUSTOMER', 'complaint', {name: 'CustomerSupport'}],
    [
      'WORKER',
      'complaint',
      {name: 'WorkerMain', params: {screen: 'WorkerJobs'}},
    ],
    ['WORKER', 'leave', {name: 'WorkerLeavePayroll'}],
    ['WORKER', 'payroll', {name: 'WorkerPayslips'}],
    ['ADMIN', 'booking', {name: 'NotificationScreen'}],
    ['CUSTOMER', 'unknown', {name: 'NotificationScreen'}],
  ] as const)(
    'routes %s notification type %s to %s',
    (role, type, destination) => {
      expect(getNotificationDestination(role, type)).toEqual(destination);
    },
  );
});
