jest.mock('react-native-vector-icons/Feather', () => 'Feather');
jest.mock('../app/store/store', () => ({logout: jest.fn()}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { refresh: jest.fn() },
  useNetInfo: () => ({ isConnected: true }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
  },
}));

import {
  getDrawerMenuConfig,
  hasAvailableIntroductoryTrial,
  isCurrentDrawerDestination,
} from '../app/components/mobile/ui';

describe('drawer route selection', () => {
  it('orders customer destinations and keeps society management customer-only', () => {
    const config = getDrawerMenuConfig('CUSTOMER');

    expect(config.items.map(item => item.route)).toEqual([
      'CustomerMain',
      'CustomerBookings',
      'CustomerTrialBooking',
      'CustomerScheduleRequests',
      'CustomerStatus',
      'CustomerMemberships',
      'CustomerOffers',
      'CustomerTransactions',
      'CustomerWallet',
      'CustomerSupport',
    ]);
    expect(config.showSocietyManagement).toBe(true);
    expect(config.items.some(item => item.route === 'CustomerOffers')).toBe(
      true,
    );
    expect(config.items.some(item => item.route === 'CustomerProfile')).toBe(
      false,
    );
    expect(config.items.some(item => item.route === 'CustomerCompany')).toBe(
      false,
    );
    expect(config.items.some(item => item.route === 'NotificationScreen')).toBe(
      false,
    );
  });

  it('hides Offers & Ads when the customer preference is enabled', () => {
    const hiddenConfig = getDrawerMenuConfig('CUSTOMER', {
      hideOffersAndAds: true,
    });
    const visibleConfig = getDrawerMenuConfig('CUSTOMER', {
      hideOffersAndAds: false,
    });

    expect(
      hiddenConfig.items.some(item => item.route === 'CustomerOffers'),
    ).toBe(false);
    expect(
      visibleConfig.items.some(item => item.route === 'CustomerOffers'),
    ).toBe(true);
  });

  it('orders worker destinations without society management', () => {
    const config = getDrawerMenuConfig('WORKER');

    expect(config.items.map(item => item.route)).toEqual([
      'WorkerMain',
      'WorkerAttendanceReport',
      'WorkerCashTransactions',
      'WorkerLeavePayroll',
      'WorkerPauseTasks',
      'WorkerPayslips',
    ]);
    expect(config.showSocietyManagement).toBe(false);
    expect(config.items.some(item => item.route === 'CustomerOffers')).toBe(
      false,
    );
    expect(config.items.some(item => item.route === 'WorkerMemberships')).toBe(
      false,
    );
    expect(config.items.some(item => item.route === 'WorkerProfile')).toBe(
      false,
    );
    expect(config.items.some(item => item.route === 'WorkerCompany')).toBe(
      false,
    );
    expect(config.items.some(item => item.route === 'NotificationScreen')).toBe(
      false,
    );
  });

  it('only treats an eligible, available society as an available trial', () => {
    expect(hasAvailableIntroductoryTrial(undefined)).toBe(false);
    expect(hasAvailableIntroductoryTrial([])).toBe(false);
    expect(
      hasAvailableIntroductoryTrial([
        {trialAvailable: false, cars: [{eligible: true}]},
        {trialAvailable: true, cars: [{eligible: false}]},
      ]),
    ).toBe(false);
    expect(
      hasAvailableIntroductoryTrial([
        {trialAvailable: true, cars: [{eligible: true}]},
      ]),
    ).toBe(true);
  });

  it('does not re-navigate to the current stack screen', () => {
    expect(isCurrentDrawerDestination('CustomerStatus', 'CustomerStatus')).toBe(
      true,
    );
    expect(
      isCurrentDrawerDestination('CustomerStatus', 'CustomerMemberships'),
    ).toBe(false);
  });

  it('treats the Home drawer item as active only on the Home tab', () => {
    expect(
      isCurrentDrawerDestination('CustomerMain', 'CustomerDashboard'),
    ).toBe(true);
    expect(
      isCurrentDrawerDestination('CustomerMain', 'CustomerBooking'),
    ).toBe(false);
    expect(isCurrentDrawerDestination('WorkerMain', 'WorkerDashboard')).toBe(
      true,
    );
  });
});
