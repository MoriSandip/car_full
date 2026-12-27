import type {NavigatorParamList} from '../navigators/navigation-route';

export type NotificationRoute = Extract<
  keyof NavigatorParamList,
  | 'CustomerBookings'
  | 'CustomerSupport'
  | 'CustomerTransactions'
  | 'NotificationScreen'
  | 'WorkerCashTransactions'
  | 'WorkerJobs'
  | 'WorkerLeavePayroll'
  | 'WorkerPayslips'
>;

export type NotificationDestination =
  | {name: 'WorkerMain'; params: {screen: 'WorkerJobs'}}
  | {name: Exclude<NotificationRoute, 'WorkerJobs'>};

const getNotificationRoute = (
  role: unknown,
  referenceType?: unknown,
): NotificationRoute => {
  const normalizedRole = typeof role === 'string' ? role.toUpperCase() : '';
  const type =
    typeof referenceType === 'string' ? referenceType.toLowerCase() : '';
  const isCustomer = normalizedRole === 'CUSTOMER';
  const isWorker = normalizedRole === 'WORKER';

  if (type === 'booking' || type === 'service' || type === 'task') {
    if (isWorker) return 'WorkerJobs';
    if (isCustomer) return 'CustomerBookings';
  }
  if (type === 'payment' || type === 'transaction') {
    if (isWorker) return 'WorkerCashTransactions';
    if (isCustomer) return 'CustomerTransactions';
  }
  if (type === 'complaint' || type === 'support' || type === 'ticket') {
    if (isCustomer) return 'CustomerSupport';
    if (isWorker) return 'WorkerJobs';
  }
  if (type === 'leave' && isWorker) return 'WorkerLeavePayroll';
  if (type === 'payroll' && isWorker) return 'WorkerPayslips';

  return 'NotificationScreen';
};

export const getNotificationDestination = (
  role: unknown,
  referenceType?: unknown,
): NotificationDestination => {
  const route = getNotificationRoute(role, referenceType);
  return route === 'WorkerJobs'
    ? {name: 'WorkerMain', params: {screen: 'WorkerJobs'}}
    : {name: route};
};
