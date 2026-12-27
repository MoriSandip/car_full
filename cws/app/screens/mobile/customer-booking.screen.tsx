import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Modal,

  ScrollView,
  StyleSheet,


} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  colors,
  FormFieldError,
  InfoMessage,
  LoadingSkeleton,
  LoadingMessage,
  Page,
  SegmentedTabs,
  TextField,
} from '../../components/mobile/ui';
import {BottomSheet} from '../../components/bottomSheet/BottomSheet';
import {
  useCreateCustomerBookingMutation,
  useCreateCustomerBookingsBatchMutation,
  useGetAvailableSlotsQuery,
  useGetMyBookingsQuery,
  useGetMyCarsQuery,
  useGetMyMembershipsQuery,
  useGetPublicAppSettingsQuery,
  useGetWashServicesQuery,
  useStartStripeBookingsCheckoutMutation,
} from '../../store/customer.api';
import { useGetMyCompanyFeaturesQuery } from '../../store/company.api';
import { Booking, Car, Membership } from '../../store/types';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NavigatorParamList } from '../../navigators/navigation-route';
import { savePendingStripePayment } from '../../store/pending-payment';
import { inclusiveBookingDates } from '../../utils/booking-date-range';
import {useReducedMotion} from '../../components/mobile/motion';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';

type Props = BottomTabScreenProps<NavigatorParamList, 'CustomerBooking'>;
type BookingStep = 'details' | 'schedule' | 'payment';
const bookingSteps: BookingStep[] = ['details', 'schedule', 'payment'];

const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(date.getDate()).padStart(2, '0')}`;

const addLocalDays = (dateKey: string, days: number) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return localDate(new Date(year, month - 1, day + days));
};

const monthLabel = (date: Date) =>
  date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

const monthBounds = (date: Date) => ({
  from: localDate(new Date(date.getFullYear(), date.getMonth(), 1)),
  to: localDate(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
});

const idOf = (value: string | { _id?: string } | undefined) =>
  typeof value === 'string' ? value : value?._id ?? '';

const getMembershipWashServiceId = (membership?: Membership) => {
  if (!membership) return '';
  const snapshotId = idOf(membership.dailyWashServiceIdSnapshot ?? undefined);
  if (snapshotId) return snapshotId;
  return typeof membership.planId === 'object'
    ? idOf(membership.planId.dailyWashServiceId)
    : '';
};

const errorText = (error: unknown) => {
  const value = error as { data?: { message?: string }; message?: string };
  return value.data?.message || value.message || 'Could not create booking.';
};

const CustomerBookingScreen = ({ navigation, route }: Props) => {
  const routeBookingMode = route.params?.mode;
  const [bookingMode, setBookingMode] = useState(routeBookingMode);
  const { data: featureResponse } = useGetMyCompanyFeaturesQuery();
  const canLoadSocietyData = featureResponse?.data?.features?.societies === true;
  const canLoadMembershipData =
    featureResponse?.data?.features?.memberships === true;
  const [selectedBookingMode, setSelectedBookingMode] = useState<
    'Individual' | 'Membership'
  >('Individual');
  const [serviceId, setServiceId] = useState('');
  const [carId, setCarId] = useState('');
  const [paymentType, setPaymentType] = useState<'Individual' | 'Membership'>(
    bookingMode ?? 'Individual',
  );
  const [paymentMethod, setPaymentMethod] = useState<'Stripe' | 'Cash'>(
    'Stripe',
  );
  const [membershipId, setMembershipId] = useState('');
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [schedulingPreference, setSchedulingPreference] = useState<
    'Any' | 'Window' | 'Fixed'
  >('Any');
  const [preferredTimeStart, setPreferredTimeStart] = useState('');
  const [preferredTimeEnd, setPreferredTimeEnd] = useState('');
  const [entryInstructions, setEntryInstructions] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState('');
  const [bookingStep, setBookingStep] = useState<BookingStep>('details');
  const bookingFormScrollRef =
    useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    setBookingMode(routeBookingMode);
    if (routeBookingMode) {
      setSelectedBookingMode(routeBookingMode);
    }
  }, [routeBookingMode]);

  useEffect(() => {
    if (bookingMode) {
      setPaymentType(bookingMode);
      setBookingStep('details');
      setMembershipId('');
      setServiceId('');
      setStartDate('');
      setEndDate('');
    }
  }, [bookingMode]);

  const closeBookingForm = () => {
    if (isSubmitting) return;
    setBookingMode(undefined);
    setCarId('');
    setServiceId('');
    setPaymentType('Individual');
    setPaymentMethod('Stripe');
    setMembershipId('');
    const currentMonth = new Date();
    setMonth(
      new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1),
    );
    setStartDate('');
    setEndDate('');
    setSchedulingPreference('Any');
    setPreferredTimeStart('');
    setPreferredTimeEnd('');
    setEntryInstructions('');
    setError('');
    setFieldErrors({});
    setSuccess('');
    setBookingStep('details');
    navigation.setParams({mode: undefined});
  };

  useEffect(() => {
    if (
      !canLoadMembershipData &&
      paymentType === 'Membership' &&
      bookingMode !== 'Membership'
    ) {
      setPaymentType('Individual');
      setMembershipId('');
    }
  }, [bookingMode, canLoadMembershipData, paymentType]);

  useEffect(() => {
    bookingFormScrollRef.current?.scrollTo({y: 0, animated: true});
  }, [bookingStep]);

  const carsQuery = useGetMyCarsQuery(undefined, {
    skip: !bookingMode || !canLoadSocietyData,
  });
  const membershipsQuery = useGetMyMembershipsQuery(undefined, {
    skip:
      !bookingMode ||
      !canLoadMembershipData ||
      bookingMode === 'Individual',
  });
  const [startBookingsCheckout] = useStartStripeBookingsCheckoutMutation();
  const cars = (carsQuery.data?.data ?? []).filter(
    car => car.status === 'Active' && car.verificationStatus === 'VERIFIED',
  );
  const existingBookingsQuery = useGetMyBookingsQuery({page: 1, limit: 100});
  const selectedCar = cars.find(car => car._id === carId);
  const selectedSocietyId = idOf(selectedCar?.societyId);
  const servicesQuery = useGetWashServicesQuery(
    selectedSocietyId || undefined,
    {
      skip: !bookingMode || !selectedSocietyId,
    },
  );
  const publicSettingsQuery = useGetPublicAppSettingsQuery(
    selectedSocietyId || undefined,
    { skip: !selectedSocietyId },
  );
  const services = (servicesQuery.data?.data ?? []).filter(
    service => service.status === 'Active',
  );
  const { from, to } = monthBounds(month);
  const availabilityFrom = startDate || from;
  const availabilityTo = endDate || startDate || to;
  const dateRange = useMemo(
    () =>
      paymentType === 'Individual'
        ? startDate
          ? [startDate]
          : []
        : inclusiveBookingDates(startDate, endDate),
    [endDate, paymentType, startDate],
  );
  const membershipsForDates = useMemo(() => {
    if (!selectedCar || dateRange.length === 0) return [];

    return (membershipsQuery.data?.data ?? []).filter(
      (membership: Membership) => {
        const remaining =
          Number(membership.includedWashes ?? 0) -
          Number(membership.usedWashes ?? 0) -
          Number(membership.reservedWashes ?? 0);

        return (
          membership.status === 'Active' &&
          membership.paymentStatus === 'Paid' &&
          idOf(membership.carId) === selectedCar._id &&
          idOf(membership.societyId) === idOf(selectedCar.societyId) &&
          idOf(membership.flatId) === idOf(selectedCar.flatId) &&
          dateRange.every(
            date =>
              date >= membership.startDate.slice(0, 10) &&
              date <= membership.endDate.slice(0, 10),
          ) &&
          remaining > 0
        );
      },
    );
  }, [membershipsQuery.data?.data, selectedCar, dateRange]);
  const selectedMembership = membershipsForDates.find(
    membership => membership._id === membershipId,
  );
  const membershipServiceId =
    getMembershipWashServiceId(selectedMembership);
  const bookingServiceId =
    paymentType === 'Membership' ? membershipServiceId : serviceId;
  const slotsQuery = useGetAvailableSlotsQuery(
    {
      serviceId: bookingServiceId,
      societyId: selectedSocietyId,
      from: availabilityFrom,
      to: availabilityTo,
    },
    { skip: !bookingServiceId || !selectedSocietyId },
  );
  const slots = useMemo(
    () => slotsQuery.currentData?.data ?? [],
    [slotsQuery.currentData],
  );
  const datesWithSlots = useMemo(
    () =>
      new Set(
        slots
          .filter(slot => slot.isBooked === 'available')
          .map(slot => slot.date.slice(0, 10)),
      ),
    [slots],
  );
  const chosenBookings = useMemo(
    () => dateRange.filter(date => datesWithSlots.has(date)),
    [dateRange, datesWithSlots],
  );
  const selectedService = services.find(
    service => service._id === bookingServiceId,
  );
  const operations = publicSettingsQuery.data?.data?.operations;
  const operationsNotice = operations?.bookingSuspended
    ? operations.suspensionReason ||
      'Bookings are temporarily suspended at this location.'
    : operations?.weatherPause
    ? operations.weatherMessage ||
      'Bookings are paused due to weather at this location.'
    : operations?.equipmentAvailable === false
    ? 'Bookings are temporarily unavailable because essential equipment is being serviced.'
    : operations?.waterAvailable === false &&
      selectedService?.requiresWater !== false
    ? 'Water is temporarily unavailable. Choose a waterless service if available.'
    : '';
  const [createBookingsBatch, bookingState] =
    useCreateCustomerBookingsBatchMutation();
  const [createBooking, singleBookingState] =
    useCreateCustomerBookingMutation();

  const calendarCells = useMemo(() => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const dayCount = new Date(year, monthIndex + 1, 0).getDate();
    const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
    return [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: dayCount }, (_, index) => index + 1),
    ];
  }, [month]);
  const today = localDate(new Date());
  const hasExistingCarBooking = (date: string) =>
    Boolean(
      selectedCar &&
        existingBookingsQuery.data?.data?.some(booking => {
          if (
            idOf(booking.carId) !== selectedCar._id ||
            booking.status === 'Cancelled'
          ) {
            return false;
          }
          const bookingStart = (booking.startDate ?? booking.bookingDate).slice(
            0,
            10,
          );
          const bookingEnd = (booking.endDate ?? booking.bookingDate).slice(
            0,
            10,
          );
          return bookingStart <= date && date <= bookingEnd;
        }),
    );

  const changeMonth = (direction: number) => {
    setMonth(
      current =>
        new Date(current.getFullYear(), current.getMonth() + direction, 1),
    );
  };

  const validateStep = (step: BookingStep) => {
    const errors: Record<string, string> = {};
    let errorKeys: string[] = [];

    if (step === 'details') {
      errorKeys = ['carId', 'serviceId'];
      if (!selectedCar) {
        errors.carId = 'Choose an active verified car.';
      }
      if (paymentType === 'Individual' && !serviceId) {
        errors.serviceId = 'Choose a wash service.';
      }
    } else if (step === 'schedule') {
      errorKeys = ['startDate', 'endDate', 'timePreference'];
      if (!startDate) {
        errors.startDate =
          paymentType === 'Individual'
            ? 'Choose a booking date.'
            : 'Choose a start date.';
      }
      if (paymentType === 'Membership' && !endDate) {
        errors.endDate = 'Choose an end date.';
      }
      if (
        paymentType === 'Individual' &&
        startDate &&
        (startDate < today || startDate > addLocalDays(today, 3))
      ) {
        errors.startDate =
          'Single Wash bookings are available only from today through the next 3 days.';
      }
      if (
        paymentType === 'Individual' &&
        startDate &&
        existingBookingsQuery.isFetching
      ) {
        errors.startDate = 'Wait for existing bookings to finish loading.';
      } else if (
        paymentType === 'Individual' &&
        startDate &&
        hasExistingCarBooking(startDate)
      ) {
        errors.startDate =
          'This car already has a booking on that date. Choose another date.';
      }
      if (
        schedulingPreference === 'Fixed' &&
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTimeStart)
      ) {
        errors.timePreference = 'Enter a fixed time in HH:mm format.';
      }
      if (
        schedulingPreference === 'Window' &&
        (!/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTimeStart) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTimeEnd) ||
          preferredTimeStart >= preferredTimeEnd)
      ) {
        errors.timePreference =
          'Enter a valid availability window with an end after its start.';
      }
      if (paymentType === 'Membership' && dateRange.length > 31) {
        errors.endDate = 'Choose a date range of at most 31 days.';
      }
    } else {
      errorKeys = ['membershipId'];
      if (paymentType === 'Membership' && !selectedMembership) {
        errors.membershipId =
          'Choose an eligible purchased membership for these dates.';
      }
      if (
        paymentType === 'Membership' &&
        selectedMembership &&
        !membershipServiceId
      ) {
        errors.membershipId =
          'This membership has no daily wash service configured. Contact support.';
      }
    }

    setFieldErrors(previous => {
      const next = {...previous};
      errorKeys.forEach(key => delete next[key]);
      return {...next, ...errors};
    });
    return Object.keys(errors).length === 0;
  };

  const goToBookingStep = (targetStep: BookingStep) => {
    setError('');
    const currentIndex = bookingSteps.indexOf(bookingStep);
    const targetIndex = bookingSteps.indexOf(targetStep);

    if (targetIndex <= currentIndex) {
      setBookingStep(targetStep);
      return;
    }

    for (let index = currentIndex; index < targetIndex; index += 1) {
      const step = bookingSteps[index];
      if (!validateStep(step)) {
        setBookingStep(step);
        return;
      }
    }
    setBookingStep(targetStep);
  };

  const handleBook = async () => {
    setError('');
    setSuccess('');
    for (const step of bookingSteps) {
      if (!validateStep(step)) {
        setBookingStep(step);
        return;
      }
    }
    if (slotsQuery.isFetching) {
      setError(
        paymentType === 'Individual'
          ? 'Wait for booking-date availability to finish loading.'
          : 'Wait for date-range availability to finish loading.',
      );
      return;
    }
    if (chosenBookings.length === 0) {
      setFieldErrors({
        [paymentType === 'Individual' ? 'startDate' : 'endDate']:
          paymentType === 'Individual'
            ? 'Choose a date with service hours available.'
            : 'Choose a date range with service hours available.',
      });
      return;
    }
    if (!selectedCar) {
      setBookingStep('details');
      return;
    }
    const societyId =
      typeof selectedCar.societyId === 'string'
        ? selectedCar.societyId
        : selectedCar.societyId._id;
    const flatId =
      typeof selectedCar.flatId === 'string'
        ? selectedCar.flatId
        : selectedCar.flatId._id;
    if (!societyId || !flatId) {
      setError('Your car does not have a valid flat and society attached.');
      return;
    }

    setIsSubmitting(true);
    let createdBookings: Booking[] = [];
    const bookingFailures: string[] = [];
    const checkoutFailures: string[] = [];
    try {
      const bookingPayload = {
          societyId,
          flatId,
          carId: selectedCar._id,
          serviceId: bookingServiceId,
          bookingDate:
            paymentType === 'Individual' ? startDate : chosenBookings[0],
          ...(paymentType === 'Membership' ? {startDate, endDate} : {}),
          schedulingPreference,
          ...(schedulingPreference !== 'Any'
            ? {preferredTimeStart}
            : {}),
          ...(schedulingPreference === 'Window'
            ? {preferredTimeEnd}
            : {}),
          ...(schedulingPreference === 'Fixed'
            ? {bookingTime: preferredTimeStart}
            : {}),
          paymentType,
          ...(paymentType === 'Individual' ? { paymentMethod } : {}),
          ...(paymentType === 'Membership' && selectedMembership
            ? { membershipId: selectedMembership._id }
            : {}),
          remarks: entryInstructions.trim(),
        };
      if (paymentType === 'Individual') {
        const result = await createBooking(bookingPayload).unwrap();
        createdBookings = [result.data];
      } else {
        const result = await createBookingsBatch({
          bookings: [bookingPayload],
        }).unwrap();
        createdBookings = result.data.created;
        bookingFailures.push(
          ...result.data.failures.map(
            failure => `${failure.bookingDate}: ${failure.message}`,
          ),
        );
      }
    } catch (requestError) {
      const message = errorText(requestError);
      bookingFailures.push(
        `${paymentType === 'Individual' ? startDate : chosenBookings[0]}: ${message}`,
      );
    }

    const payableBookingIds = createdBookings
      .filter(booking => booking.amountPayable > 0)
      .map(booking => booking._id);
    if (
      paymentType === 'Individual' &&
      paymentMethod === 'Stripe' &&
      payableBookingIds.length > 0
    ) {
      try {
        const checkout = await startBookingsCheckout({
          bookingIds: payableBookingIds,
        }).unwrap();
        if (!checkout.data.alreadyPaid) {
          if (!checkout.data.url) {
            throw new Error('Checkout URL is unavailable.');
          }
          await savePendingStripePayment({
            sessionId: checkout.data.sessionId,
            kind: 'booking',
          });
          await Linking.openURL(checkout.data.url);
        }
      } catch {
        checkoutFailures.push('the selected range');
      }
    }

    const skippedCount = dateRange.length - chosenBookings.length;
    setSuccess(
      `Booking range result: ${createdBookings.length} created; ${skippedCount} day(s) skipped.${
        createdBookings.length > 0 &&
        paymentType === 'Individual' &&
        paymentMethod === 'Cash'
          ? ' Pay cash to the assigned worker on each service day.'
          : ''
      }`,
    );
    if (bookingFailures.length || checkoutFailures.length) {
      setError(
        [
          bookingFailures.length
            ? `${
                bookingFailures.length
              } booking(s) failed: ${bookingFailures.join('; ')}`
            : '',
          checkoutFailures.length
            ? `Checkout could not be opened for ${checkoutFailures.join(
                ', ',
              )}. Retry payment from My Bookings.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    }
    if (bookingFailures.length === 0) {
      setCarId('');
      setServiceId('');
      setPaymentType(bookingMode ?? 'Individual');
      setPaymentMethod('Stripe');
      setMembershipId('');
      const currentMonth = new Date();
      setMonth(
        new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1),
      );
      setStartDate('');
      setEndDate('');
      setSchedulingPreference('Any');
      setPreferredTimeStart('');
      setPreferredTimeEnd('');
      setEntryInstructions('');
      setFieldErrors({});
    }
    setIsSubmitting(false);
  };

  const bookingSelector = (
      <Page>
        <View style={styles.bookingIntro}>
          <View style={styles.introIcon}>
            <Feather name="sparkles" size={22} color={colors.white} />
          </View>
          <View style={styles.introCopy}>
            <Text style={styles.introEyebrow}>A FRESHER RIDE STARTS HERE</Text>
            <Text style={styles.introTitle}>Book your next wash</Text>
            <Text style={styles.introDescription}>
              Choose a booking type that works best for you.
            </Text>
          </View>
        </View>
        <View style={styles.bookingModeHeading}>
          <Text style={styles.bookingModeHeadingTitle}>Choose your wash plan</Text>
          <Text style={styles.bookingModeHeadingStep}>STEP 1 OF 1</Text>
        </View>
        <View style={styles.bookingModeTabs}>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{selected: selectedBookingMode === 'Individual'}}
            onPress={() => setSelectedBookingMode('Individual')}
            style={[
              styles.bookingModeTab,
              selectedBookingMode === 'Individual' &&
                styles.bookingModeTabSelected,
            ]}>
            <View style={styles.bookingModeTabTop}>
              <View
                style={[
                  styles.bookingModeTabIcon,
                  selectedBookingMode === 'Individual' &&
                    styles.bookingModeTabIconSelected,
                ]}>
                <Feather
                  name="droplet"
                  size={17}
                  color={
                    selectedBookingMode === 'Individual'
                      ? colors.primary
                      : colors.muted
                  }
                />
              </View>
              {selectedBookingMode === 'Individual' ? (
                <Feather
                  name="check-circle"
                  size={17}
                  color={colors.primary}
                />
              ) : null}
            </View>
            <Text
              style={[
                styles.bookingModeTabTitle,
                selectedBookingMode === 'Individual' &&
                  styles.bookingModeTabTitleSelected,
              ]}>
              Single wash
            </Text>
            <Text style={styles.bookingModeTabDescription}>
              Book and pay per service
            </Text>
          </TouchableOpacity>
          {canLoadMembershipData ? (
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityState={{
                selected: selectedBookingMode === 'Membership',
              }}
              onPress={() => setSelectedBookingMode('Membership')}
              style={[
                styles.bookingModeTab,
                selectedBookingMode === 'Membership' &&
                  styles.bookingModeTabSelected,
              ]}>
              <View style={styles.bookingModeTabTop}>
                <View
                  style={[
                    styles.bookingModeTabIcon,
                    selectedBookingMode === 'Membership' &&
                      styles.bookingModeTabIconSelected,
                  ]}>
                  <Feather
                    name="award"
                    size={17}
                    color={
                      selectedBookingMode === 'Membership'
                        ? colors.primary
                        : colors.muted
                    }
                  />
                </View>
                {selectedBookingMode === 'Membership' ? (
                  <Feather
                    name="check-circle"
                    size={17}
                    color={colors.primary}
                  />
                ) : null}
              </View>
              <Text
                style={[
                  styles.bookingModeTabTitle,
                  selectedBookingMode === 'Membership' &&
                    styles.bookingModeTabTitleSelected,
                ]}>
                Membership
              </Text>
              <Text style={styles.bookingModeTabDescription}>
                Use a prepaid membership wash
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.bookingModeHint}>
          <Feather name="shield" size={15} color={colors.primary} />
          <Text style={styles.bookingModeHintText}>
            {selectedBookingMode === 'Membership'
              ? 'We’ll check your active membership and available washes next.'
              : 'Choose your vehicle, service and available dates next.'}
          </Text>
        </View>
        <ActionButton
          title={
            selectedBookingMode === 'Membership'
              ? 'Continue with membership'
              : 'Continue with single wash'
          }
          onPress={() => {
            setPaymentType(selectedBookingMode);
            setBookingStep('details');
            setBookingMode(selectedBookingMode);
          }}
        />
      </Page>
  );

  return (
    <>
      {bookingSelector}
      {bookingMode ? (
        <BottomSheet
          visible
          setVisible={visible => {
            if (!visible) closeBookingForm();
          }}>
          <View style={styles.bookingSheet}>
            <View style={styles.bookingSheetHeader}>
              <Text style={styles.bookingSheetTitle}>
                {bookingMode === 'Membership'
                  ? 'Membership wash booking'
                  : 'Single wash booking'}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close booking form"
                accessibilityState={{disabled: isSubmitting}}
                disabled={isSubmitting}
                onPress={closeBookingForm}
                style={styles.bookingSheetClose}>
                <Feather name="x" size={20} color={colors.ink} />
              </TouchableOpacity>
            </View>
            <ScrollView
              ref={bookingFormScrollRef}
              style={styles.bookingSheetScroll}
              contentContainerStyle={styles.bookingSheetContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              nestedScrollEnabled
              automaticallyAdjustKeyboardInsets
              showsVerticalScrollIndicator={false}>
      <View style={styles.bookingIntro}>
        <View style={styles.introIcon}>
          <Feather name="droplet" size={22} color={colors.white} />
        </View>
        <View style={styles.introCopy}>
          <Text style={styles.introEyebrow}>
            {bookingMode === 'Membership' ? 'MEMBERSHIP WASH' : 'SINGLE WASH'}
          </Text>
          <Text style={styles.introTitle}>
            {bookingMode === 'Membership'
              ? 'Book with your membership'
              : 'Book a single wash'}
          </Text>
          <Text style={styles.introDescription}>
            Choose your dates and tell us when your car is available. Flexible
            times are matched to worker capacity.
          </Text>
        </View>
      </View>
      <View style={styles.bookingStepTabs}>
        <SegmentedTabs
          active={bookingStep}
          tabs={[
            {value: 'details', label: 'Details', icon: 'truck'},
            {value: 'schedule', label: 'Schedule', icon: 'calendar'},
            {value: 'payment', label: 'Payment', icon: 'credit-card'},
          ]}
          onChange={value => {
            if (
              value === 'details' ||
              value === 'schedule' ||
              value === 'payment'
            ) {
              goToBookingStep(value);
            }
          }}
        />
      </View>
      {servicesQuery.isLoading || carsQuery.isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : servicesQuery.isError || carsQuery.isError ? (
        <>
          <InfoMessage
            text="Could not load cars or services. Check your connection and retry."
            variant="error"
          />
          <ActionButton
            title="Retry loading"
            variant="secondary"
            onPress={() => {
              servicesQuery.refetch();
              if (canLoadSocietyData) carsQuery.refetch();
            }}
          />
        </>
      ) : null}

      {bookingStep === 'details' ? (
        <>
      <View style={styles.section}>
        <StepHeading step="01" title="Select your car" />
        {cars.length === 0 ? (
          <>
            <InfoMessage
              text={
                canLoadSocietyData
                  ? 'No verified active car is available. Register your society, flat, and car first; admin verification is required before booking.'
                  : 'No verified active car is available for booking.'
              }
            />
            {canLoadSocietyData && (
              <ActionButton
                title="Open my setup"
                variant="secondary"
                onPress={() => navigation.navigate('CustomerSociety')}
              />
            )}
          </>
        ) : (
          <SelectField
            label="Vehicle"
            placeholder="Choose a verified car"
            icon="truck"
            value={carId}
            options={cars.map(car => ({
              value: car._id,
              label: `${car.registrationNumber} · ${car.make} ${car.model}`,
              description: [car.carType, entityLabel(car.flatId)]
                .filter(Boolean)
                .join(' · '),
              icon: 'truck',
            }))}
            onChange={value => {
              setCarId(value);
              setServiceId('');
              setPaymentType(bookingMode ?? 'Individual');
              setMembershipId('');
              setFieldErrors(previous => {
                const next = {...previous};
                delete next.carId;
                delete next.serviceId;
                delete next.membershipId;
                return next;
              });
            }}
          />
        )}
        <FormFieldError message={fieldErrors.carId} />
        {selectedCar ? (
          <InfoMessage
            text={`This booking uses the verified service address: ${
              typeof selectedCar.societyId === 'string'
                ? 'registered society'
                : selectedCar.societyId.name || 'registered society'
            } · ${entityLabel(selectedCar.flatId)}. Ask Support to approve any location change before the booking is updated.`}
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <StepHeading step="02" title="Choose wash service" />
        {paymentType === 'Membership' ? (
          <InfoMessage
            text={
              selectedMembership
                ? 'The daily wash service is included with this membership plan.'
                : 'The membership plan will select its included daily wash service automatically.'
            }
          />
        ) : services.length === 0 && !servicesQuery.isLoading ? (
          <InfoMessage text="No active wash services are available right now." />
        ) : (
          <SelectField
            label="Wash service"
            placeholder="Choose a service"
            icon="droplet"
            value={serviceId}
            options={services.map(service => ({
              value: service._id,
              label: service.name,
              description: `${service.durationMinutes} min · ₹${service.price}`,
              icon: serviceIcon(service.name),
            }))}
            onChange={value => {
              setServiceId(value);
              setStartDate('');
              setEndDate('');
              setPaymentType(bookingMode ?? 'Individual');
              setMembershipId('');
              setFieldErrors(previous => {
                const next = {...previous};
                delete next.serviceId;
                delete next.startDate;
                delete next.endDate;
                delete next.membershipId;
                return next;
              });
            }}
          />
        )}
        <FormFieldError message={fieldErrors.serviceId} />
        {paymentType === 'Membership' &&
        selectedMembership &&
        !membershipServiceId ? (
          <InfoMessage
            text="This membership has no daily wash service configured. Contact Support."
            variant="error"
          />
        ) : null}
      </View>
        </>
      ) : null}
      {bookingStep === 'schedule' ? (
        <>
      <View style={styles.section}>
        <View style={styles.stepHeader}>
          <StepHeading
            step="03"
            title={
              paymentType === 'Individual'
                ? 'Select a booking date'
                : 'Select a date range'
            }
          />
          {slotsQuery.isFetching ? (
            <MotionAwareActivityIndicator
              size="small"
              color={colors.primary}
              accessibilityLabel="Checking service availability"
            />
          ) : null}
        </View>
        <View style={styles.calendarCard}>
          <View style={styles.fieldLabelRow}>
            <Text style={styles.fieldLabel}>
              {paymentType === 'Individual' ? 'BOOKING DATE' : 'DATE RANGE'}
            </Text>
            <Text style={styles.fieldHint}>Required</Text>
          </View>
          <View style={styles.monthHeader}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => changeMonth(-1)}
              style={styles.monthArrow}
            >
              <Feather name="chevron-left" size={20} color={colors.ink} />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>{monthLabel(month)}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => changeMonth(1)}
              style={styles.monthArrow}
            >
              <Feather name="chevron-right" size={20} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <View style={styles.calendarGrid}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
              <Text key={`${day}-${index}`} style={styles.weekday}>
                {day}
              </Text>
            ))}
            {calendarCells.map((day, index) => {
              if (!day) {
                return (
                  <View key={`empty-${index}`} style={styles.emptyDayCell} />
                );
              }
              const date = localDate(
                new Date(month.getFullYear(), month.getMonth(), day),
              );
              const isPast = date < today;
              const isRangeEndpoint = date === startDate || date === endDate;
              const isInRange =
                paymentType === 'Membership' &&
                Boolean(endDate) &&
                date > startDate &&
                date < endDate;
              const hasSlots = datesWithSlots.has(date);
              const beyondSingleWashLimit =
                paymentType === 'Individual' &&
                date > addLocalDays(today, 3);
              const alreadyBooked =
                paymentType === 'Individual' && hasExistingCarBooking(date);
              const enabled =
                Boolean(serviceId) &&
                !isPast &&
                !beyondSingleWashLimit &&
                !alreadyBooked;
              return (
                <TouchableOpacity
                  key={date}
                  disabled={!enabled}
                  accessibilityRole="button"
                  accessibilityLabel={`${date}${
                    hasSlots ? ', service hours available' : ''
                  }${alreadyBooked ? ', already booked for this car' : ''}`}
                  accessibilityState={{
                    selected: isRangeEndpoint || isInRange,
                    disabled: !enabled,
                  }}
                  onPress={() => {
                    if (paymentType === 'Individual') {
                      setStartDate(date);
                      setEndDate('');
                    } else if (!startDate || endDate) {
                      setStartDate(date);
                      setEndDate('');
                    } else if (date >= startDate) {
                      setEndDate(date);
                    } else {
                      setStartDate(date);
                      setEndDate('');
                    }
                    setMembershipId('');
                    setFieldErrors(previous => {
                      const next = {...previous};
                      delete next.startDate;
                      delete next.endDate;
                      delete next.membershipId;
                      return next;
                    });
                  }}
                  style={[
                    styles.dayCell,
                    isInRange && styles.dayInRange,
                    isRangeEndpoint && styles.daySelected,
                    !enabled && styles.dayDisabled,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      isInRange && styles.dayTextInRange,
                      isRangeEndpoint && styles.dayTextSelected,
                      !enabled && styles.dayTextDisabled,
                    ]}
                  >
                    {day}
                  </Text>
                  {hasSlots && !isRangeEndpoint && !isInRange ? (
                    <View style={styles.availableDot} />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.legend}>
            {paymentType === 'Individual'
              ? 'Choose one date, from today through the next 3 days. Green dots indicate dates with service hours.'
              : 'Tap a start date, then an end date. Green dots indicate dates with service hours.'}
          </Text>
          <FormFieldError
            message={fieldErrors.startDate || fieldErrors.endDate}
          />
          {startDate ? (
            <View style={styles.rangeLabel}>
              <Feather name="calendar" size={15} color={colors.primaryDark} />
              <Text style={styles.rangeLabel}>
                {paymentType === 'Individual'
                  ? `Selected date: ${startDate}`
                  : endDate
                    ? `Selected: ${startDate} – ${endDate}`
                    : `Start: ${startDate} · Choose an end date`}
              </Text>
            </View>
          ) : null}
          {startDate || endDate ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setStartDate('');
                setEndDate('');
                setMembershipId('');
                setFieldErrors(previous => {
                  const next = {...previous};
                  delete next.startDate;
                  delete next.endDate;
                  delete next.membershipId;
                  return next;
                });
              }}
            >
              <Text style={styles.clearRange}>
                {paymentType === 'Individual'
                  ? 'Clear booking date'
                  : 'Clear date range'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {!serviceId ? (
          <InfoMessage text="Choose a service first to load this month's schedule." />
        ) : slotsQuery.isError ? (
          <>
            <InfoMessage
              text="Could not load availability. Please retry your connection."
              variant="error"
            />
            <ActionButton
              title="Retry availability"
              variant="secondary"
              onPress={() => slotsQuery.refetch()}
            />
          </>
        ) : null}
      </View>

      <View style={styles.section}>
        <StepHeading step="04" title="Car availability" />
        <SelectField
          label="When is your car available?"
          placeholder="Choose a time preference"
          icon="clock"
          value={schedulingPreference}
          options={[
            {value: 'Any', label: 'Any operating time'},
            {value: 'Window', label: 'Flexible time window'},
            {value: 'Fixed', label: 'Fixed start time'},
          ]}
          onChange={value => {
            setSchedulingPreference(value as 'Any' | 'Window' | 'Fixed');
            setPreferredTimeStart('');
            setPreferredTimeEnd('');
            setFieldErrors(previous => {
              const next = {...previous};
              delete next.timePreference;
              return next;
            });
          }}
        />
        {schedulingPreference !== 'Any' ? (
          <TextField
            label={
              schedulingPreference === 'Fixed'
                ? 'Service time (HH:mm)'
                : 'Available from (HH:mm)'
            }
            accessibilityLabel={
              schedulingPreference === 'Fixed'
                ? 'Fixed service time'
                : 'Availability window start time'
            }
            placeholder="07:00"
            value={preferredTimeStart}
            onChangeText={value => {
              setPreferredTimeStart(value);
              setFieldErrors(previous => {
                const next = {...previous};
                delete next.timePreference;
                return next;
              });
            }}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
          />
        ) : null}
        {schedulingPreference === 'Window' ? (
          <TextField
            label="Available until (HH:mm)"
            accessibilityLabel="Availability window end time"
            placeholder="10:00"
            value={preferredTimeEnd}
            onChangeText={value => {
              setPreferredTimeEnd(value);
              setFieldErrors(previous => {
                const next = {...previous};
                delete next.timePreference;
                return next;
              });
            }}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
          />
        ) : null}
        <FormFieldError message={fieldErrors.timePreference} />
        <InfoMessage
          text={
            schedulingPreference === 'Window'
              ? 'The wash will start within this window and finish before it ends, subject to worker availability.'
              : schedulingPreference === 'Fixed'
              ? 'A fixed-time request will not be moved automatically. If no worker is available, admin coordination is required.'
              : 'The system will choose a time that fits society hours and available worker capacity.'
          }
        />
      </View>

      <View style={styles.section}>
        <StepHeading step="05" title="Service schedule" />
        {operationsNotice ? <InfoMessage text={operationsNotice} /> : null}
        {!startDate ? (
          <InfoMessage
            text={
              paymentType === 'Individual'
                ? 'Select one booking date. The service time is scheduled within your society’s operating hours.'
                : 'Select a start and end date. The service time is scheduled within the operating hours configured for your society.'
            }
          />
        ) : paymentType === 'Membership' && !endDate ? (
          <InfoMessage text="Choose an end date to check which dates have service hours." />
        ) : slotsQuery.isFetching ? (
          <LoadingMessage text="Checking service hours for the selected date range..." />
        ) : (
          <View style={styles.dateSlotList}>
            {dateRange.map(date => {
              const isAvailable = datesWithSlots.has(date);
              return (
                <View key={date} style={styles.dateSlotCard}>
                  <View style={styles.dateSlotHeader}>
                    <View style={styles.dateSlotLabel}>
                      <Feather
                        name="calendar"
                        size={16}
                        color={colors.primary}
                      />
                      <Text style={styles.dateSlotTitle}>
                        {new Date(`${date}T00:00:00`).toLocaleDateString(
                          undefined,
                          { weekday: 'short', month: 'short', day: 'numeric' },
                        )}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.availabilityStatus,
                        isAvailable && styles.availableDateText,
                      ]}
                    >
                      {isAvailable ? 'Available' : 'Unavailable'}
                    </Text>
                  </View>
                  {!isAvailable ? (
                    <Text style={styles.noSlots}>
                      No operating hours available · this date will be skipped
                    </Text>
                  ) : (
                    <Text style={styles.noSlots}>
                      We’ll match an available worker to your requested time.
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )}
        {dateRange.length > 0 && !slotsQuery.isFetching ? (
          <Text style={styles.rangeSummary}>
            {chosenBookings.length} date(s) available ·{' '}
            {dateRange.length - chosenBookings.length} day(s) will be skipped
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <StepHeading step="06" title="Entry and parking instructions" />
        <Text>
          Add gate/security instructions, parking access details, or other
          information the worker needs to find your vehicle.
        </Text>
        <TextField
          accessibilityLabel="Entry and parking instructions"
          placeholder="Gate, entry, or parking instructions (optional)"
          value={entryInstructions}
          onChangeText={setEntryInstructions}
          multiline
          maxLength={1000}
        />
      </View>
        </>
      ) : null}
      {bookingStep === 'payment' ? (
        <>
      <View style={styles.section}>
        <StepHeading
          step="07"
          title={
            bookingMode === 'Membership'
              ? 'Membership wash'
              : 'Single wash payment'
          }
        />
        {bookingMode === 'Individual' ? (
          <InfoMessage text="This single wash is booked and paid for individually." />
        ) : null}
        {paymentType === 'Membership' ? (
          membershipsQuery.isLoading ? (
            <LoadingMessage text="Loading your memberships..." />
          ) : membershipsQuery.isError ? (
            <>
              <InfoMessage
                text="Could not load memberships. Retry before using a membership wash."
                variant="error"
              />
              <ActionButton
                title="Retry memberships"
                variant="secondary"
                onPress={() => membershipsQuery.refetch()}
              />
            </>
          ) : !startDate ? (
            <InfoMessage text="Choose a date range first to check memberships valid for those dates." />
          ) : membershipsForDates.length ? (
            <SelectField
              label="Eligible membership"
              placeholder="Choose a membership"
              icon="award"
              value={membershipId}
              options={membershipsForDates.map(membership => ({
                value: membership._id,
                label: `${entityLabel(membership.carId)} · Membership`,
                description: `${Math.max(
                  0,
                  Number(membership.includedWashes ?? 0) -
                    Number(membership.usedWashes ?? 0) -
                    Number(membership.reservedWashes ?? 0),
                )} washes available · valid for selected dates`,
              }))}
              onChange={value => {
                setMembershipId(value);
                setFieldErrors(previous => {
                  const next = {...previous};
                  delete next.membershipId;
                  return next;
                });
              }}
            />
          ) : (
            <InfoMessage text="No active, paid membership with enough remaining washes matches this car and the selected dates." />
          )
        ) : null}
        <FormFieldError message={fieldErrors.membershipId} />
        {paymentType === 'Individual' ? (
          <>
            <StepHeading step="08" title="Payment method" />
            <SelectField
              label="How would you like to pay?"
              placeholder="Choose a payment method"
              icon="credit-card"
              value={paymentMethod}
              options={[
                {
                  value: 'Stripe',
                  label: 'Pay online',
                  description: 'Complete payment securely after booking.',
                },
                {
                  value: 'Cash',
                  label: 'Cash to the worker',
                  description: 'Pay on the selected service date.',
                },
              ]}
              onChange={value => {
                if (value === 'Stripe' || value === 'Cash') {
                  setPaymentMethod(value);
                }
              }}
            />
          </>
        ) : null}
      </View>
        </>
      ) : null}
      {selectedCar &&
      (selectedService ||
        (paymentType === 'Membership' && selectedMembership)) ? (
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <View style={styles.summaryIcon}>
              <Feather name="clipboard" size={17} color={colors.primary} />
            </View>
            <Text style={styles.summaryTitle}>Your booking</Text>
          </View>
          <SummaryRow
            label="Vehicle"
            value={`${selectedCar.registrationNumber} · ${selectedCar.make} ${selectedCar.model}`}
          />
          <SummaryRow
            label="Wash"
            value={selectedService?.name ?? 'Included daily wash service'}
          />
          <SummaryRow
            label="Selected dates"
            value={`${chosenBookings.length} wash${
              chosenBookings.length === 1 ? '' : 'es'
            } · ${dateRange.length - chosenBookings.length} skipped`}
          />
          <SummaryRow
            label="Payment"
            value={
              paymentType === 'Membership'
                ? selectedMembership
                  ? 'Purchased membership'
                  : 'Choose a membership'
                : paymentMethod === 'Stripe'
                ? 'Pay online'
                : 'Cash to the worker'
            }
            last
          />
        </View>
      ) : null}

      {error ? <InfoMessage text={error} variant="error" /> : null}
      {success ? <InfoMessage text={success} variant="success" /> : null}
      <ActionButton
        title={
          bookingStep === 'details'
            ? 'Continue to schedule'
            : bookingStep === 'schedule'
              ? 'Continue to payment'
              : bookingState.isLoading ||
                singleBookingState.isLoading ||
                isSubmitting
                ? 'Booking...'
                : paymentType === 'Individual'
                  ? 'Confirm single wash booking'
                  : 'Confirm range booking'
        }
        onPress={() => {
          if (bookingStep === 'details') {
            goToBookingStep('schedule');
          } else if (bookingStep === 'schedule') {
            goToBookingStep('payment');
          } else {
            handleBook();
          }
        }}
        disabled={
          bookingStep === 'payment' &&
          (bookingState.isLoading ||
            singleBookingState.isLoading ||
            isSubmitting)
        }
      />
            </ScrollView>
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
};

const entityLabel = (value: Car['flatId']) =>
  typeof value === 'string'
    ? 'Registered flat'
    : [value.block, value.flatNumber].filter(Boolean).join(' · ') ||
      'Registered flat';

type SelectOption = {
  value: string;
  label: string;
  description?: string;
  icon?: React.ComponentProps<typeof Feather>['name'];
};

const serviceIcon = (
  serviceName: string,
): React.ComponentProps<typeof Feather>['name'] => {
  const name = serviceName.toLowerCase();
  if (name.includes('interior')) return 'home';
  if (name.includes('exterior')) return 'sun';
  return 'droplet';
};

const SelectField = ({
  label,
  placeholder,
  icon,
  value,
  options,
  onChange,
}: {
  label: string;
  placeholder: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
}) => {
  const [visible, setVisible] = useState(false);
  const reduceMotion = useReducedMotion();
  const selectedOption = options.find(option => option.value === value);

  return (
    <>
      <View style={styles.selectField}>
        <Text style={styles.selectLabel}>{label}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${
            selectedOption?.label ?? placeholder
          }`}
          accessibilityState={{
            expanded: visible,
            disabled: options.length === 0,
          }}
          disabled={options.length === 0}
          onPress={() => setVisible(true)}
          activeOpacity={0.8}
          style={[
            styles.selectControl,
            visible && styles.selectControlOpen,
            options.length === 0 && styles.selectControlDisabled,
          ]}
        >
          <View style={styles.selectIcon}>
            <Feather name={icon} size={18} color={colors.primary} />
          </View>
          <View style={styles.selectCopy}>
            <Text
              numberOfLines={1}
              style={[
                styles.selectValue,
                !selectedOption && styles.selectPlaceholder,
              ]}
            >
              {selectedOption?.label ?? placeholder}
            </Text>
            {selectedOption?.description ? (
              <Text numberOfLines={1} style={styles.selectDescription}>
                {selectedOption.description}
              </Text>
            ) : null}
          </View>
          <View style={styles.selectArrow}>
            <Feather
              name={visible ? 'chevron-up' : 'chevron-down'}
              size={17}
              color={colors.muted}
            />
          </View>
        </TouchableOpacity>
      </View>

      <Modal
        visible={visible}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.selectOverlay}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close options"
            onPress={() => setVisible(false)}
            style={styles.selectBackdrop}
          />
          <View style={styles.selectSheet}>
            <View style={styles.selectSheetHeader}>
              <View style={styles.selectSheetHeading}>
                <Text style={styles.selectSheetTitle}>{label}</Text>
                <Text style={styles.selectSheetSubtitle}>
                  Choose one option
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close options"
                onPress={() => setVisible(false)}
                style={styles.selectClose}
              >
                <Feather name="x" size={19} color={colors.ink} />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={styles.selectOptions}
              contentContainerStyle={styles.selectOptionsContent}
              showsVerticalScrollIndicator={false}
            >
              {options.map(option => {
                const selected = option.value === value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onChange(option.value);
                      setVisible(false);
                    }}
                    style={[
                      styles.selectOption,
                      selected && styles.selectOptionSelected,
                    ]}
                  >
                    <View style={styles.selectOptionIcon}>
                      <Feather
                        name={option.icon ?? icon}
                        size={17}
                        color={selected ? colors.primary : colors.muted}
                      />
                    </View>
                    <View style={styles.selectOptionCopy}>
                      <Text style={styles.selectOptionTitle}>
                        {option.label}
                      </Text>
                      {option.description ? (
                        <Text style={styles.selectOptionDescription}>
                          {option.description}
                        </Text>
                      ) : null}
                    </View>
                    <Feather
                      name={selected ? 'check-circle' : 'circle'}
                      size={20}
                      color={selected ? colors.primary : '#AAB8C2'}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const StepHeading = ({ step, title }: { step: string; title: string }) => (
  <View style={styles.stepHeading}>
    <Text style={styles.stepNumber}>{step}</Text>
    <Text style={styles.sectionTitle}>{title}</Text>
  </View>
);

const SummaryRow = ({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) => (
  <View style={[styles.summaryRow, last && styles.summaryRowLast]}>
    <Text style={styles.summaryLabel}>{label}</Text>
    <Text style={styles.summaryValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  bookingSheet: {
    maxHeight: '98%',
    paddingTop: 8,
    backgroundColor: colors.white,
  },
  bookingSheetScroll: {
    flexShrink: 1,
  },
  bookingSheetContent: {
    width: '100%',
    gap: 14,
    paddingHorizontal: 18,
    paddingBottom: 28,
  },
  bookingSheetHeader: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
  },
  bookingSheetTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  bookingSheetClose: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  bookingStepTabs: {
    width: '100%',
    alignSelf: 'stretch',
  },
  section: {
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E1E9EE',
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  stepHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNumber: {
    width: 30,
    height: 30,
    lineHeight: 30,
    borderRadius: 8,
    overflow: 'hidden',
    textAlign: 'center',
    backgroundColor: colors.paleBlue,
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
  },
  bookingIntro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 20,
    borderRadius: 8,
    backgroundColor: colors.primaryDark,
  },
  introIcon: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  introCopy: { flex: 1, gap: 4 },
  introEyebrow: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  introTitle: { color: colors.white, fontSize: 18, fontWeight: '800' },
  introDescription: {
    marginTop: 2,
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    lineHeight: 18,
  },
  bookingModeHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bookingModeHeadingTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  bookingModeHeadingStep: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.muted,
  },
  bookingModeTabs: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  bookingModeTab: {
    flex: 1,
    minHeight: 126,
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  bookingModeTabSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  bookingModeTabTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bookingModeTabIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  bookingModeTabIconSelected: {backgroundColor: colors.primarySoft},
  bookingModeTabTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.ink,
  },
  bookingModeTabTitleSelected: {color: colors.primaryDark},
  bookingModeTabDescription: {
    fontSize: 10,
    lineHeight: 14,
    color: colors.muted,
  },
  bookingModeHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 2,
  },
  bookingModeHintText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  selectField: { gap: 8 },
  selectLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  selectControl: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: '#D5E0E7',
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  selectControlOpen: { borderColor: colors.primary },
  selectControlPressed: { opacity: 0.82 },
  selectControlDisabled: { opacity: 0.55 },
  selectIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  selectCopy: { flex: 1, gap: 4 },
  selectValue: { fontSize: 14, fontWeight: '700', color: colors.ink },
  selectPlaceholder: { fontWeight: '600', color: colors.muted },
  selectDescription: { fontSize: 12, color: colors.muted },
  selectArrow: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#F2F6F8',
  },
  selectOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(17,35,48,0.42)',
  },
  selectBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  selectSheet: {
    maxHeight: '78%',
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 28,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: colors.white,
  },
  selectSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingBottom: 4,
  },
  selectSheetHeading: { flex: 1, gap: 4 },
  selectSheetTitle: { fontSize: 20, fontWeight: '800', color: colors.ink },
  selectSheetSubtitle: { fontSize: 14, color: colors.muted },
  selectClose: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  selectOptions: { marginTop: 12 },
  selectOptionsContent: { gap: 10, paddingBottom: 4 },
  selectOption: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  selectOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  selectOptionIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  selectOptionCopy: { flex: 1, gap: 4 },
  selectOptionTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  selectOptionDescription: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  fieldLabelRow: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
    color: colors.muted,
  },
  fieldHint: { fontSize: 12, fontWeight: '700', color: colors.primary },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calendarCard: {
    gap: 14,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthArrow: {
    height: 36,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  monthTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: {
    width: '14.2857%',
    height: 32,
    lineHeight: 32,
    textAlign: 'center',
    fontWeight: '700',
    color: colors.muted,
    fontSize: 12,
  },
  dayCell: {
    position: 'relative',
    width: '14.2857%',
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#F6F8FA',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  emptyDayCell: { width: '14.2857%', height: 42 },
  dayInRange: {
    backgroundColor: '#D9F0EF',
    borderColor: '#C4E8E5',
  },
  daySelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  dayDisabled: { opacity: 0.36 },
  dayText: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  dayTextInRange: { color: colors.primary, fontWeight: '700' },
  dayTextSelected: { color: colors.white, fontWeight: '800' },
  dayTextDisabled: { color: colors.muted },
  availableDot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 4,
    backgroundColor: '#18A477',
    bottom: 3,
  },
  legend: {
    paddingTop: 4,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
    textAlign: 'center',
  },
  rangeLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  rangeLabelText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
    textAlign: 'center',
  },
  clearRange: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 4,
  },
  dateSlotList: { gap: 10 },
  dateSlotCard: {
    gap: 8,
    padding: 14,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#DFE8ED',
  },
  dateSlotHeader: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  dateSlotLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateSlotTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  availabilityStatus: { fontSize: 10, fontWeight: '800', color: colors.muted },
  availableDateText: { color: colors.primaryDark },
  noSlots: { fontSize: 12, color: colors.muted },
  rangeSummary: {
    fontSize: 12,
    color: colors.ink,
    textAlign: 'right',
    fontWeight: '700',
  },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    width: '31%',
    minHeight: 62,
    borderWidth: 1.5,
    borderColor: '#E1E8ED',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFB',
    gap: 2,
  },
  slotSelected: {
    borderColor: colors.primaryDark,
    backgroundColor: colors.primary,
  },
  slotPressed: { opacity: 0.78 },
  slotDisabled: { backgroundColor: '#EEF1F3' },
  slotText: { fontSize: 14, fontWeight: '800', color: colors.ink },
  slotEnd: { fontSize: 10, color: colors.muted },
  slotTextSelected: { color: colors.white },
  slotTextDisabled: { color: '#8797A5' },
  summaryCard: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 8,
  },
  summaryIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  summaryTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  summaryRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  summaryRowLast: { borderBottomWidth: 0 },
  summaryLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  summaryValue: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
  },
});

export default CustomerBookingScreen;
