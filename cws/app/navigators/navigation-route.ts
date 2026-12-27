import type {NavigatorScreenParams} from '@react-navigation/native';

export type CustomerTabParamList = {
  ['CustomerDashboard']: undefined;
  ['CustomerBooking']: {mode?: 'Individual' | 'Membership'} | undefined;
  ['CustomerOffers']: undefined;
  ['CustomerProfile']: undefined;
};

export type WorkerTabParamList = {
  ['WorkerDashboard']: undefined;
  ['WorkerJobs']: undefined;
  ['WorkerMemberships']: undefined;
  ['WorkerAttendance']: undefined;
};

export type NavigatorParamList = {
  ['OnBoardingScreen']: undefined;
  ['OnBoardingScreenTwo']: undefined;
  ['SignInScreen']: undefined;
  ['SignUpScreen']: undefined;
  ['ResetScreen']: undefined;
  ['VerifyScreen']: undefined;
  ['OtpScreen']: undefined;
  ['HomeScreen']: undefined;
  ['ProfileScreen']: undefined;
  ['NotificationScreen']: undefined;
  ['MessageScreen']: undefined;
  ['SearchScreen']: undefined;
  ['CarScreen']: undefined;
  ['rootStack']: undefined;
  ['ReviewScreen']: undefined;
  ['BookingDetailsScreen']: undefined;
  ['BookingPaymentScreen']: undefined;
  ['BookingConfirmationScreen']: undefined;
  ['BookingStatusScreen']: undefined;
  ['EditScreen']: undefined;
  ['ChatScreen']: undefined;
  ['AuthScreen']: undefined;
  ['CustomerDashboard']: undefined;
  ['CustomerMain']: NavigatorScreenParams<CustomerTabParamList> | undefined;
  ['CustomerBooking']: {mode?: 'Individual' | 'Membership'} | undefined;
  ['CustomerOffers']: undefined;
  ['CustomerBookings']: undefined;
  ['CustomerTrialBooking']: undefined;
  ['CustomerScheduleRequests']: undefined;
  ['CustomerTransactions']: undefined;
  ['CustomerWallet']: undefined;
  ['CustomerStatus']: undefined;
  ['CustomerMemberships']: undefined;
  ['CustomerSupport']: undefined;
  ['CustomerSociety']: undefined;
  ['CustomerFlat']: undefined;
  ['CustomerCar']: undefined;
  ['CustomerProfile']: undefined;
  ['CustomerCompany']: undefined;
  ['WorkerDashboard']: undefined;
  ['WorkerMain']: NavigatorScreenParams<WorkerTabParamList> | undefined;
  ['WorkerJobs']: undefined;
  ['WorkerMemberships']: undefined;
  ['WorkerAttendance']: undefined;
  ['WorkerAttendanceReport']: undefined;
  ['WorkerCashTransactions']: undefined;
  ['WorkerProfile']: undefined;
  ['WorkerCompany']: undefined;
  ['WorkerLeavePayroll']: undefined;
  ['WorkerPauseTasks']: undefined;
  ['WorkerPayslips']: undefined;
  ['Settings']: undefined;
};

export type ScreenName = keyof NavigatorParamList;
