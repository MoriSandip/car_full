import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Linking,

  RefreshControl,
  ScrollView,
  StyleSheet,


} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import RemoteImage from '../../components/mobile/RemoteImage';
import DateTimePicker, {
  DateType,
  useDefaultStyles,
} from 'react-native-ui-datepicker';
import {
  ActionButton,
  Card,
  colors,
  DetailsSheet,
  FormFieldError,
  IconActionButton,
  InfoMessage,
  LoadingMessage,
  ListItemEntrance,
  ListItemTouchableOpacity,
  Page,
  SegmentedTabs,
  TextField,
  showGlobalError,
} from '../../components/mobile/ui';
import { BottomSheet } from '../../components/bottomSheet/BottomSheet';
import {
  useGetAvailableSlotsQuery,
  useGetMyBookingsQuery,
  useGetMyCarsQuery,
  useGetMySupportTicketsQuery,
  useCreateCashReceiptLinkMutation,
  usePayBookingWithWalletMutation,
  useStartStripeBookingCheckoutMutation,
  useSubmitBookingReviewMutation,
  useRequestBookingCompletionCodeMutation,
  useSubmitBookingSatisfactionMutation,
  useUpdateCustomerBookingMutation,
  useRespondToBookingScheduleOfferMutation,
  useGetActiveAdvertisementsQuery,
  useDismissAdvertisementMutation,
} from '../../store/customer.api';
import { useAppSelector } from '../../store/hooks';
import { useGetMyCompanyFeaturesQuery } from '../../store/company.api';
import { Booking } from '../../store/types';
import { singleDayAvailabilityRange } from '../../utils/availability-range';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NavigatorParamList } from '../../navigators/navigation-route';
import { savePendingStripePayment } from '../../store/pending-payment';

type Props = BottomTabScreenProps<NavigatorParamList, 'CustomerDashboard'>;

const errorMessage = (error: unknown) =>
  (error as {data?: {message?: string}; message?: string})?.data?.message ||
  (error as {message?: string})?.message ||
  'Please try again in a moment.';

const CustomerHomeScreen = ({ navigation }: Props) => {
  const user = useAppSelector(state => state.auth.user);
  const [advertisementVisible, setAdvertisementVisible] = useState(false);
  const advertisementsQuery = useGetActiveAdvertisementsQuery();
  const [dismissAdvertisement] = useDismissAdvertisementMutation();
  const [dismissedAdvertisementIds, setDismissedAdvertisementIds] = useState<
    Set<string>
  >(() => new Set());
  const dismissingAdvertisementIds = useRef(new Set<string>());
  const activeAdvertisements = advertisementsQuery.data?.data ?? [];
  const activeAdvertisement = activeAdvertisements.find(
    advertisement => !dismissedAdvertisementIds.has(advertisement._id),
  );
  const activeAdvertisementId = activeAdvertisement?._id;

  useEffect(() => {
    setAdvertisementVisible(Boolean(activeAdvertisementId));
  }, [activeAdvertisementId]);

  useEffect(() => {
    if (advertisementsQuery.isError) {
      showGlobalError(errorMessage(advertisementsQuery.error));
    }
  }, [advertisementsQuery.error, advertisementsQuery.isError]);

  const dismissCurrentAdvertisement = async () => {
    const advertisementId = activeAdvertisement?._id;
    if (!advertisementId) {
      setAdvertisementVisible(false);
      return;
    }
    if (dismissingAdvertisementIds.current.has(advertisementId)) return;
    dismissingAdvertisementIds.current.add(advertisementId);
    setDismissedAdvertisementIds(previous => {
      const next = new Set(previous);
      next.add(advertisementId);
      return next;
    });
    setAdvertisementVisible(false);
    try {
      await dismissAdvertisement(advertisementId).unwrap();
    } catch (error) {
      showGlobalError(errorMessage(error));
    } finally {
      dismissingAdvertisementIds.current.delete(advertisementId);
    }
  };

  const setAdvertisementSheetVisible = (visible: boolean) => {
    if (visible) {
      setAdvertisementVisible(true);
    } else {
      dismissCurrentAdvertisement();
    }
  };
  const { data: featureResponse } = useGetMyCompanyFeaturesQuery();
  const canLoadSocietyData = featureResponse?.data?.features?.societies === true;
  const canLoadMembershipsData =
    featureResponse?.data?.features?.memberships === true;
  const canLoadSupportData = featureResponse?.data?.features?.support === true;
  const bookingsQuery = useGetMyBookingsQuery();
  const carsQuery = useGetMyCarsQuery(undefined, {
    skip: !canLoadSocietyData,
  });
  const supportTicketsQuery = useGetMySupportTicketsQuery(undefined, {
    skip: !canLoadSupportData,
  });
  const supportUpdates =
    supportTicketsQuery.data?.meta?.adminUpdates ?? 0;
  const bookings = bookingsQuery.data?.data ?? [];
  const pendingBookings = bookings.filter(
    booking => booking.status === 'Pending',
  ).length;
  const completedBookings = bookings.filter(
    booking => booking.status === 'Completed',
  ).length;
  const upcoming = bookings
    .filter(booking => !['Completed', 'Cancelled'].includes(booking.status))
    .slice(0, 3);

  return (
    <Page
      listData={
        bookingsQuery.isLoading || bookingsQuery.isError ? [] : upcoming
      }
      isLoading={bookingsQuery.isLoading}
      isFetching={bookingsQuery.isFetching}
      isError={bookingsQuery.isError}
      errorMessage="Bookings could not be loaded. Pull to refresh."
      emptyTitle="No upcoming washes"
      emptyMessage="Pick a service, choose a day and book an available time slot."
      emptyAction={
        <ActionButton
          title="Plan your first wash"
          onPress={() => navigation.navigate('CustomerBooking')}
        />
      }
      listKeyExtractor={booking => booking._id}
      renderListItem={({ item, index }) => (
        <BookingPreview booking={item} entranceIndex={index} />
      )}
      refreshControl={
        <RefreshControl
          refreshing={bookingsQuery.isFetching || carsQuery.isFetching}
          onRefresh={() => {
            bookingsQuery.refetch();
            if (canLoadSocietyData) carsQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      {activeAdvertisement ? (
        <BottomSheet
          visible={advertisementVisible}
          setVisible={setAdvertisementSheetVisible}
        >
          <View style={styles.advertisementSheet}>
            <View style={styles.advertisementHeader}>
              <Text style={styles.advertisementHeaderLabel}>SPECIAL OFFER</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Dismiss advertisement"
                onPress={dismissCurrentAdvertisement}
                style={styles.closeButton}
              >
                <Feather name="x" size={19} color={colors.ink} />
              </TouchableOpacity>
            </View>
            {activeAdvertisement.imageUrl ? (
              <RemoteImage
                source={{uri: activeAdvertisement.imageUrl}}
                style={styles.advertisementImage}
              />
            ) : null}
            <Text style={styles.advertisementTitle}>{activeAdvertisement.title}</Text>
            {activeAdvertisement.description ? (
              <Text style={styles.advertisementDescription}>
                {activeAdvertisement.description}
              </Text>
            ) : null}
            <ActionButton
              title="Close"
              onPress={dismissCurrentAdvertisement}
              variant="secondary"
            />
          </View>
        </BottomSheet>
      ) : null}
      <View style={styles.hero}>
        <View style={styles.heroDecoration} />
        <View style={styles.heroEyebrow}>
          <Feather name="sun" size={13} color="#B5E4E2" />
          <Text style={styles.heroEyebrow}>CAR CARE, MADE EASY</Text>
        </View>
        <Text style={styles.heroTitle}>
          Hi {user?.name?.trim().split(/\s+/)[0] || 'there'}
        </Text>
        <Text style={styles.heroSubtitle}>
          Your next wash is just a few taps away.
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('CustomerBooking')}
          activeOpacity={0.8}
          style={styles.bookButton}
        >
          <Feather name="calendar" size={17} color={colors.primaryDark} />
          <Text style={styles.bookButtonText}>Book a wash</Text>
          <Feather name="arrow-up-right" size={17} color={colors.primaryDark} />
        </TouchableOpacity>
      </View>

      {canLoadSocietyData && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('CustomerSociety')}
          activeOpacity={0.8}
          style={styles.assetsButton}
        >
          <View style={styles.assetsIcon}>
            <Feather name="truck" size={18} color={colors.primary} />
          </View>
          <View style={styles.assetsCopy}>
            <Text style={styles.assetsTitle} numberOfLines={1}>
              Set up home & cars
            </Text>
            <Text style={styles.assetsSubtitle} numberOfLines={1}>
              Manage your location and vehicles
            </Text>
          </View>
          <Feather name="chevron-right" size={19} color={colors.muted} />
        </TouchableOpacity>
      )}

      {canLoadMembershipsData && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('CustomerMemberships')}
          activeOpacity={0.8}
          style={styles.assetsButton}
        >
          <View style={styles.assetsIcon}>
            <Feather name="award" size={18} color={colors.primary} />
          </View>
          <View style={styles.assetsCopy}>
            <Text style={styles.assetsTitle} numberOfLines={1}>
              Active memberships
            </Text>
            <Text style={styles.assetsSubtitle} numberOfLines={1}>
              View plans and covered vehicles
            </Text>
          </View>
          <Feather name="chevron-right" size={19} color={colors.muted} />
        </TouchableOpacity>
      )}

      {canLoadSupportData && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('CustomerSupport')}
          activeOpacity={0.8}
          style={styles.assetsButton}>
          <View style={styles.assetsIcon}>
            <Feather name="life-buoy" size={18} color={colors.primary} />
          </View>
          <View style={styles.assetsCopy}>
            <Text style={styles.assetsTitle}>Support updates</Text>
            <Text style={styles.assetsSubtitle}>
              {supportUpdates > 0
                ? `${supportUpdates} new support update${
                    supportUpdates === 1 ? '' : 's'
                  }`
                : 'Check your latest support tickets'}
            </Text>
          </View>
          <Feather name="chevron-right" size={19} color={colors.muted} />
        </TouchableOpacity>
      )}

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Your activity</Text>
        <Text style={styles.sectionCaption}>ALL TIME</Text>
      </View>
      <View style={styles.stats}>
        <ListItemEntrance index={0} style={styles.statEntrance}>
          <StatTile
            icon="calendar"
            label="Bookings"
            value={
              bookingsQuery.isLoading
                ? '—'
                : bookingsQuery.isError
                ? '!'
                : String(bookings.length)
            }
            tint="teal"
          />
        </ListItemEntrance>
        <ListItemEntrance index={1} style={styles.statEntrance}>
          <StatTile
            icon="clock"
            label="Pending"
            value={
              bookingsQuery.isLoading
                ? '—'
                : bookingsQuery.isError
                ? '!'
                : String(pendingBookings)
            }
            tint="orange"
          />
        </ListItemEntrance>
        <ListItemEntrance index={2} style={styles.statEntrance}>
          <StatTile
            icon="check-circle"
            label="Completed"
            value={
              bookingsQuery.isLoading
                ? '—'
                : bookingsQuery.isError
                ? '!'
                : String(completedBookings)
            }
            tint="green"
          />
        </ListItemEntrance>
        {canLoadSocietyData && (
          <ListItemEntrance index={3} style={styles.statEntrance}>
            <StatTile
              icon="truck"
              label="My cars"
              value={
                carsQuery.isLoading
                  ? '—'
                  : carsQuery.isError
                  ? '!'
                  : String(carsQuery.data?.data?.length ?? 0)
              }
              tint="blue"
            />
          </ListItemEntrance>
        )}
      </View>

      <View style={styles.heading}>
        <View style={styles.upcomingHeading}>
          <Text style={styles.sectionTitle}>Upcoming washes</Text>
          <Text style={styles.sectionCaption}>YOUR NEXT BOOKINGS</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('CustomerBookings')}
          style={styles.viewAllButton}
        >
          <Text style={styles.link}>View all</Text>
          <Feather name="arrow-right" size={15} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {null}
    </Page>
  );
};

const statTints = {
  teal: { background: '#E4F3F2', foreground: '#087F8C' },
  orange: { background: '#FFF1E2', foreground: '#BE6A18' },
  green: { background: '#E7F5EE', foreground: '#19805B' },
  blue: { background: '#EAF0FF', foreground: '#526BC4' },
};

const StatTile = ({
  icon,
  label,
  value,
  tint,
}: {
  icon: string;
  label: string;
  value: string;
  tint: keyof typeof statTints;
}) => (
  <Card style={styles.statTile}>
    <View style={styles.statTileTop}>
      <View
        style={[
          styles.statIcon,
          { backgroundColor: statTints[tint].background },
        ]}
      >
        <Feather name={icon} size={16} color={statTints[tint].foreground} />
      </View>
      <Text style={styles.statNumber}>{value}</Text>
    </View>
    <Text style={styles.statLabel}>{label}</Text>
  </Card>
);

const formatTimelineTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(date);
};

const formatWorkDuration = (value?: number) => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map(part => String(part).padStart(2, '0'))
    .join(':');
};

const DetailRow = ({ title, value }: { title: string; value: string }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{title}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
);

export const BookingPreview = ({
  booking,
  onMonthlyReminder,
  entranceIndex,
}: {
  booking: Booking;
  onMonthlyReminder?: (booking: Booking) => void;
  entranceIndex?: number;
}) => {
  const [rescheduling, setRescheduling] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleError, setRescheduleError] = useState('');
  const [rescheduleDateError, setRescheduleDateError] = useState('');
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [ratingError, setRatingError] = useState('');
  const [completionCode, setCompletionCode] = useState('');
  const [satisfactionError, setSatisfactionError] = useState('');
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [detailTab, setDetailTab] = useState<
    'overview' | 'vehicle' | 'progress'
  >('overview');
  const dateStyles = useDefaultStyles();
  const [startCheckout, checkoutState] =
    useStartStripeBookingCheckoutMutation();
  const [createReceiptLink, receiptState] = useCreateCashReceiptLinkMutation();
  const [payWithWallet, walletPaymentState] = usePayBookingWithWalletMutation();
  const [updateBooking, updateState] = useUpdateCustomerBookingMutation();
  const [respondToScheduleOffer, scheduleOfferState] =
    useRespondToBookingScheduleOfferMutation();
  const [submitReview, reviewState] = useSubmitBookingReviewMutation();
  const [requestCompletionCode, completionCodeState] =
    useRequestBookingCompletionCodeMutation();
  const [submitSatisfaction, satisfactionState] =
    useSubmitBookingSatisfactionMutation();
  const serviceId =
    typeof booking.serviceId === 'string'
      ? booking.serviceId
      : booking.serviceId?._id ?? '';
  const societyId =
    typeof booking.societyId === 'string'
      ? booking.societyId
      : booking.societyId?._id ?? '';
  const car = typeof booking.carId === 'string' ? null : booking.carId;
  const worker = typeof booking.workerId === 'string' ? null : booking.workerId;
  const hasAssignedWorker = Boolean(booking.workerId);
  const requestedAvailability =
    booking.schedulingPreference === 'Window'
      ? `Available ${booking.preferredTimeStart}–${booking.preferredTimeEnd}`
      : booking.schedulingPreference === 'Fixed'
      ? `Fixed time ${booking.preferredTimeStart || booking.bookingTime}`
      : '';
  const carLabel = car
    ? [car.registrationNumber, car.make, car.model].filter(Boolean).join(' ')
    : 'Car details unavailable';
  const statusLabel =
    booking.status === 'InProgress' ? 'In progress' : booking.status;
  const statusBadgeTone =
    booking.status === 'Completed'
      ? styles.statusBadgeComplete
      : booking.status === 'Cancelled'
      ? styles.statusBadgeCancelled
      : booking.status === 'InProgress'
      ? styles.statusBadgeActive
      : styles.statusBadgeUpcoming;
  const statusTextTone =
    booking.status === 'Completed'
      ? styles.statusTextComplete
      : booking.status === 'Cancelled'
      ? styles.statusTextCancelled
      : booking.status === 'InProgress'
      ? styles.statusTextActive
      : styles.statusTextUpcoming;
  const workStatusLabel = {
    NotStarted: 'Not started',
    Working: 'In progress',
    Paused: 'Paused',
    Completed: 'Completed',
  }[booking.workStatus || 'NotStarted'];
  const paymentStatusLabel =
    booking.amountPayable === 0
      ? 'Covered by membership'
      : booking.paymentMethod === 'Cash' && booking.paymentStatus !== 'Paid'
      ? 'Cash due on service day'
      : booking.paymentStatus || 'Payment pending';
  const canPayOnline =
    booking.paymentType === 'Individual' &&
    booking.paymentMethod !== 'Cash' &&
    booking.paymentStatus !== 'Paid' &&
    !['Cancelled', 'Completed'].includes(booking.status);
  const canRescheduleBooking = ![
    'Completed',
    'Cancelled',
    'InProgress',
  ].includes(booking.status);
  const canSetReminder = Boolean(
    onMonthlyReminder && booking.status !== 'Cancelled',
  );
  const scheduleOffer =
    booking.scheduleOffer?.status === 'Pending'
      ? booking.scheduleOffer
      : undefined;
  const canRespondToScheduleOffer = Boolean(
    scheduleOffer && new Date(scheduleOffer.expiresAt).getTime() > Date.now(),
  );
  const availabilityRange = singleDayAvailabilityRange(rescheduleDate);
  const slotsQuery = useGetAvailableSlotsQuery(
    { serviceId, societyId, ...availabilityRange },
    { skip: !rescheduling || !serviceId || !societyId || !rescheduleDate },
  );
  const availableSlots = useMemo(
    () =>
      (slotsQuery.data?.data ?? []).filter(
        slot =>
          slot.isBooked === 'available' &&
          new Date(
            `${slot.date.slice(0, 10)}T${slot.startTime}:00+05:30`,
          ).getTime() >=
            Date.now() + 24 * 60 * 60 * 1000,
      ),
    [slotsQuery.data],
  );

  const payOnline = async () => {
    try {
      const checkout = await startCheckout({ bookingId: booking._id }).unwrap();
      if (checkout.data.alreadyPaid) {
        Alert.alert('Payment complete', 'This booking is already paid.');
        return;
      }
      if (!checkout.data.url) {
        throw new Error('Checkout URL is unavailable.');
      }
      await savePendingStripePayment({
        sessionId: checkout.data.sessionId,
        kind: 'booking',
      });
      await Linking.openURL(checkout.data.url);
    } catch {
      showGlobalError('Unable to start payment. Please try again later.');
    }
  };

  const payWithWalletBalance = async () => {
    try {
      await payWithWallet({ bookingId: booking._id }).unwrap();
      Alert.alert('Payment complete', 'The booking was paid from your wallet.');
    } catch (error) {
      showGlobalError(
        (error as { data?: { message?: string } })?.data?.message ||
          'Your wallet must cover the full booking amount.',
      );
    }
  };

  const downloadCashReceipt = async () => {
    try {
      const result = await createReceiptLink(booking._id).unwrap();
      await Linking.openURL(result.data.url);
    } catch (error) {
      showGlobalError(
        (error as { data?: { message?: string } }).data?.message ||
          'The cash receipt could not be opened. Please try again.',
      );
    }
  };

  const saveReschedule = async () => {
    if (!rescheduleDate || availableSlots.length === 0) {
      setRescheduleDateError('Choose an available service date.');
      return;
    }
    try {
      setRescheduleError('');
      setRescheduleDateError('');
      await updateBooking({
        id: booking._id,
        body: {
          bookingDate: rescheduleDate,
        },
      }).unwrap();
      closeReschedule();
    } catch (error) {
      setRescheduleError(
        (error as { data?: { message?: string } }).data?.message ||
          'Could not reschedule this booking.',
      );
    }
  };
  const respondToScheduleOfferChoice = async (
    decision: 'accept' | 'decline',
  ) => {
    try {
      await respondToScheduleOffer({id: booking._id, decision}).unwrap();
      Alert.alert(
        decision === 'accept' ? 'New time confirmed' : 'Offer declined',
        decision === 'accept'
          ? 'Your booking has been updated to the approved time.'
          : 'Your original booking schedule remains unchanged.',
      );
    } catch (error) {
      showGlobalError(errorMessage(error));
    }
  };
  const saveReview = async () => {
    if (!rating) {
      setRatingError('Choose a rating from 1 to 5 stars.');
      return;
    }
    try {
      setReviewError('');
      setRatingError('');
      await submitReview({
        id: booking._id,
        rating,
        ...(review.trim() ? { review: review.trim() } : {}),
      }).unwrap();
    } catch (error) {
      setReviewError(
        (error as { data?: { message?: string } }).data?.message ||
          'Could not submit your review.',
      );
    }
  };
  const requestCompletionOtp = async () => {
    try {
      const response = await requestCompletionCode(booking._id).unwrap();
      setCompletionCode(response.data.code);
    } catch (error) {
      setSatisfactionError(errorMessage(error));
    }
  };
  const saveSatisfaction = async (
    status: 'Satisfied' | 'NeedsFollowUp',
  ) => {
    try {
      setSatisfactionError('');
      await submitSatisfaction({id: booking._id, status}).unwrap();
    } catch (error) {
      setSatisfactionError(errorMessage(error));
    }
  };
  const resetDetailsForm = () => {
    setRating(0);
    setReview('');
    setReviewError('');
    setRatingError('');
    setCompletionCode('');
    setSatisfactionError('');
  };
  const closeDetails = (visible: boolean) => {
    setDetailsVisible(visible);
    if (!visible) {
      resetDetailsForm();
      setDetailTab('overview');
    }
  };
  const closeReschedule = () => {
    setRescheduling(false);
    setDatePickerVisible(false);
    setRescheduleDate('');
    setRescheduleDateError('');
    setRescheduleError('');
  };

  return (
    <Card style={styles.bookingPreview}>
      <ListItemTouchableOpacity
        accessibilityLabel={`View ${
          booking.serviceNameSnapshot || 'booking'
        } details`}
        entranceIndex={entranceIndex}
        onPress={() => setDetailsVisible(true)}
        style={styles.bookingSummary}
      >
        <View style={styles.bookingCardHeader}>
          <View style={styles.bookingServiceIcon}>
            <Feather name="droplet" size={18} color={colors.primary} />
          </View>
          <View style={styles.bookingServiceCopy}>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {booking.serviceNameSnapshot || 'Car wash'}
            </Text>
            {booking.bookingKind === 'Trial' ? (
              <Text style={styles.trialBadge}>
                INTRODUCTORY TRIAL · TRAVEL FEE CASH
              </Text>
            ) : null}
            <Text style={styles.bookingCar} numberOfLines={1}>
              {carLabel}
            </Text>
          </View>
          <View style={[styles.statusBadge, statusBadgeTone]}>
            <Text
              style={[styles.statusBadgeText, statusTextTone]}
              numberOfLines={1}
            >
              {statusLabel}
            </Text>
          </View>
        </View>
        <View style={styles.bookingMetaRow}>
          <View style={styles.bookingMetaIcon}>
            <Feather name="calendar" size={14} color={colors.primary} />
          </View>
          <View style={styles.bookingMetaCopy}>
            <Text style={styles.bookingMetaLabel}>SCHEDULED</Text>
            <Text style={styles.bookingMetaValue} numberOfLines={1}>
              {new Date(booking.bookingDate).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}{' '}
              · {hasAssignedWorker
                ? booking.bookingTime
                : booking.schedulingPreference === 'Fixed'
                ? booking.preferredTimeStart || booking.bookingTime
                : 'Final time after worker assignment'}
            </Text>
            {requestedAvailability ? (
              <Text style={styles.bookingPaymentStatus} numberOfLines={1}>
                {requestedAvailability}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.bookingCardFooter}>
          <View style={styles.bookingAmountGroup}>
            <Text style={styles.bookingMetaLabel}>
              {booking.bookingKind === 'Trial' ? 'TRAVEL FEE · CASH' : 'BOOKING TOTAL'}
            </Text>
            <Text
              style={styles.bookingAmount}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {booking.bookingKind === 'Trial'
                ? `₹${Number(booking.trialTravelFeeSnapshot ?? booking.amountPayable).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
                : booking.amountPayable === 0
                ? 'Membership wash'
                : `₹${Number(booking.amountPayable).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`}
            </Text>
            <Text style={styles.bookingPaymentStatus} numberOfLines={1}>
              {paymentStatusLabel}
            </Text>
          </View>
          <Text style={styles.bookingWorkStatus} numberOfLines={1}>
            {workStatusLabel}
          </Text>
        </View>
      </ListItemTouchableOpacity>
      <ListItemTouchableOpacity
        accessibilityLabel="Manage booking"
        onPress={() => setDetailsVisible(true)}
        style={styles.manageLink}
      >
        <Text style={styles.manageLinkText}>View booking details</Text>
        <Feather name="chevron-right" size={16} color={colors.primary} />
      </ListItemTouchableOpacity>
      <DetailsSheet
        visible={detailsVisible}
        setVisible={closeDetails}
        title="Booking details & work timeline"
      >
        <View style={styles.bookingDetailHero}>
          <View style={styles.bookingDetailHeroHeader}>
            <View style={styles.bookingDetailHeroIcon}>
              <Feather name="droplet" size={20} color={colors.primary} />
            </View>
            <View style={styles.bookingDetailHeroCopy}>
              <Text style={styles.bookingDetailHeroTitle} numberOfLines={2}>
                {booking.serviceNameSnapshot || 'Car wash'}
              </Text>
              <Text style={styles.bookingCar} numberOfLines={1}>
                {carLabel}
              </Text>
            </View>
            <View style={[styles.statusBadge, statusBadgeTone]}>
              <Text
                style={[styles.statusBadgeText, statusTextTone]}
                numberOfLines={1}
              >
                {statusLabel}
              </Text>
            </View>
          </View>
          <View style={styles.bookingDetailDivider} />
          <View style={styles.bookingDetailHeroFooter}>
            <View style={styles.bookingHeroMetric}>
              <Text style={styles.bookingMetaLabel}>SCHEDULED</Text>
              <Text style={styles.bookingMetaValue}>
                {new Date(booking.bookingDate).toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}{' '}
                · {booking.bookingTime}
              </Text>
            </View>
            <View style={styles.bookingHeroMetric}>
              <Text style={styles.bookingMetaLabel}>TOTAL</Text>
              <Text style={styles.bookingAmount}>
                {booking.amountPayable === 0
                  ? 'Membership'
                  : `₹${Number(booking.amountPayable).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.timezoneHint}>
          <Feather name="clock" size={13} color={colors.muted} />
          <Text style={styles.timezoneText}>Times shown in India time</Text>
        </View>
        {!hasAssignedWorker &&
        !['Completed', 'Cancelled'].includes(booking.status) ? (
          <InfoMessage text="We have received your booking and our team is arranging a worker. For a flexible request, the final start time will stay within your selected availability; we will ask before moving it outside that preference." />
        ) : null}
        {requestedAvailability ? (
          <InfoMessage text={`Requested availability: ${requestedAvailability}.`} />
        ) : null}
        {scheduleOffer ? (
          <InfoMessage
            text={`The team proposes ${new Date(
              scheduleOffer.proposedBookingDate,
            ).toLocaleDateString('en-IN', {
              timeZone: 'Asia/Kolkata',
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })} at ${scheduleOffer.proposedBookingTime}. ${scheduleOffer.reason} Your current schedule stays unchanged until you accept.`}
          />
        ) : null}
        <SegmentedTabs
          active={detailTab}
          tabs={[
            {value: 'overview', label: 'Overview', icon: 'clipboard'},
            {value: 'vehicle', label: 'Vehicle', icon: 'truck'},
            {value: 'progress', label: 'Progress', icon: 'activity'},
          ]}
          onChange={value =>
            setDetailTab(value as 'overview' | 'vehicle' | 'progress')
          }
        />
        {detailTab === 'overview' ? (
          <>
        {scheduleOffer && canRespondToScheduleOffer ? (
          <View style={styles.bookingDetailsSection}>
            <Text style={styles.bookingDetailsHeading}>
              Approve the proposed time?
            </Text>
            <View style={styles.bookingDetailActions}>
              <ActionButton
                title="Accept new time"
                onPress={() => void respondToScheduleOfferChoice('accept')}
                disabled={scheduleOfferState.isLoading}
              />
              <ActionButton
                title="Keep current time"
                variant="secondary"
                onPress={() => void respondToScheduleOfferChoice('decline')}
                disabled={scheduleOfferState.isLoading}
              />
            </View>
          </View>
        ) : null}
        {scheduleOffer && !canRespondToScheduleOffer ? (
          <InfoMessage text="This alternative-time offer expired. Your original booking schedule remains unchanged." />
        ) : null}
        <View style={styles.bookingDetailsSection}>
          <View style={styles.bookingSectionHeading}>
            <Feather name="credit-card" size={16} color={colors.primary} />
            <Text style={styles.bookingDetailsHeading}>Booking & payment</Text>
          </View>
          <DetailRow title="Booking status" value={booking.status} />
          {booking.customerAttendanceStatus &&
          booking.customerAttendanceStatus !== 'Pending' ? (
            <DetailRow
              title="Customer availability"
              value={
                booking.customerAttendanceStatus === 'Present'
                  ? 'Present / vehicle verified'
                  : booking.customerAttendanceStatus === 'NoShowReported'
                  ? 'No-show reported; awaiting review'
                  : 'No-show confirmed'
              }
            />
          ) : null}
          <DetailRow title="Work status" value={workStatusLabel} />
          <DetailRow
            title="Worker arrival estimate"
            value={
              booking.workerEtaAt &&
              !Number.isNaN(new Date(booking.workerEtaAt).getTime())
                ? new Date(booking.workerEtaAt).toLocaleTimeString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Not shared yet'
            }
          />
          <DetailRow
            title="Payment"
            value={`${booking.paymentType} · ${
              booking.paymentMethod || '—'
            } · ${booking.paymentStatus}`}
          />
          {booking.paymentMethod === 'Cash' ? (
            <DetailRow
              title="Cash collection"
              value={
                booking.cashCollectionStatus ||
                (booking.paymentStatus === 'Paid' ? 'Received' : 'Not recorded')
              }
            />
          ) : null}
          <DetailRow
            title="Amount"
            value={
              booking.amountPayable === 0
                ? 'Covered by membership'
                : `₹${Number(booking.amountPayable).toFixed(2)}`
            }
          />
        </View>
        </>
        ) : null}
        {detailTab === 'vehicle' ? (
          <>
        <View style={styles.bookingDetailsSection}>
          <View style={styles.bookingSectionHeading}>
            <Feather name="truck" size={16} color={colors.primary} />
            <Text style={styles.bookingDetailsHeading}>Vehicle details</Text>
          </View>
          {car?.imageUrl ? (
            <RemoteImage
              source={{ uri: car.imageUrl }}
              style={styles.vehicleDetailImage}
              resizeMode="cover"
            />
          ) : null}
          <DetailRow
            title="Registration"
            value={car?.registrationNumber || '—'}
          />
          <DetailRow
            title="Make / model"
            value={[car?.make, car?.model].filter(Boolean).join(' ') || '—'}
          />
          <DetailRow title="Color" value={car?.color || '—'} />
          <DetailRow title="Vehicle type" value={car?.carType || '—'} />
          <DetailRow title="Parking" value={car?.parkingSlot || '—'} />
        </View>
        </>
        ) : null}
        {detailTab === 'overview' ? (
          <>
        <View style={styles.bookingDetailsSection}>
          <View style={styles.bookingSectionHeading}>
            <Feather name="user" size={16} color={colors.primary} />
            <Text style={styles.bookingDetailsHeading}>Wash professional</Text>
          </View>
          {worker ? (
            <>
              <View style={styles.workerIdentity}>
                {worker.imageUrl ? (
                  <RemoteImage
                    source={{ uri: worker.imageUrl }}
                    style={styles.workerAvatar}
                  />
                ) : (
                  <View
                    style={[
                      styles.workerAvatar,
                      styles.workerAvatarPlaceholder,
                    ]}
                  >
                    <Feather name="user" size={20} color={colors.primary} />
                  </View>
                )}
                <Text style={styles.workerName}>
                  {worker.name || 'Assigned worker'}
                </Text>
              </View>
              <DetailRow title="Phone" value={worker.phone || '—'} />
              <DetailRow title="Email" value={worker.email || '—'} />
              <DetailRow title="Status" value={worker.status || '—'} />
            </>
          ) : (
            <Text style={styles.body}>A worker has not been assigned yet.</Text>
          )}
        </View>
        </>
        ) : null}
        {detailTab === 'progress' ? (
          <>
        {canPayOnline || canRescheduleBooking || canSetReminder ? (
          <View style={styles.bookingDetailActions}>
            {canPayOnline ? (
              <>
                <IconActionButton
                  accessibilityLabel={
                    checkoutState.isLoading
                      ? 'Opening checkout'
                      : 'Pay online'
                  }
                  icon="credit-card"
                  onPress={payOnline}
                  disabled={checkoutState.isLoading}
                />
                <IconActionButton
                  accessibilityLabel={
                    walletPaymentState.isLoading
                      ? 'Paying with wallet'
                      : 'Pay with wallet'
                  }
                  icon="briefcase"
                  onPress={payWithWalletBalance}
                  disabled={walletPaymentState.isLoading}
                />
              </>
            ) : null}
            {canRescheduleBooking ? (
              <IconActionButton
                accessibilityLabel="Reschedule booking"
                icon="calendar"
                onPress={() => {
                  const date = new Date();
                  setRescheduleDate(
                    `${date.getFullYear()}-${String(
                      date.getMonth() + 1,
                    ).padStart(2, '0')}-${String(date.getDate()).padStart(
                      2,
                      '0',
                    )}`,
                  );
                  setRescheduleError('');
                  setRescheduleDateError('');
                  closeDetails(false);
                  setRescheduling(true);
                }}
              />
            ) : null}
            {canSetReminder && onMonthlyReminder ? (
              <IconActionButton
                accessibilityLabel="Set monthly rebooking reminder"
                icon="bell"
                onPress={() => {
                  closeDetails(false);
                  onMonthlyReminder(booking);
                }}
              />
            ) : null}
          </View>
        ) : null}
        <View style={styles.bookingDetailsSection}>
          <View style={styles.bookingSectionHeading}>
            <Feather name="camera" size={16} color={colors.primary} />
            <Text style={styles.bookingDetailsHeading}>Cleaning photos</Text>
          </View>
          <View style={styles.photoRow}>
            {[
              ['Before cleaning', booking.beforePhoto],
              ['After cleaning', booking.afterPhoto],
            ].map(([title, photo]) => (
              <View key={title} style={styles.photoItem}>
                <Text style={styles.body}>{title}</Text>
                {photo ? (
                  <RemoteImage source={{ uri: photo }} style={styles.photo} />
                ) : (
                  <Text style={styles.photoPlaceholder}>Not uploaded</Text>
                )}
              </View>
            ))}
          </View>
        </View>
        <View style={styles.bookingDetailsSection}>
          <View style={styles.bookingSectionHeading}>
            <Feather name="check-square" size={16} color={colors.primary} />
            <Text style={styles.bookingDetailsHeading}>Cleaning checklist</Text>
          </View>
          {[
            ['Exterior wash', 'exteriorWash'],
            ['Interior cleaning', 'interiorCleaning'],
            ['Dashboard', 'dashboard'],
            ['Tyre dressing', 'tyreDressing'],
            ['Vacuum cleaning', 'vacuumCleaning'],
          ].map(([title, key]) => {
            const done =
              booking.cleaningChecklist?.[
                key as keyof NonNullable<Booking['cleaningChecklist']>
              ];
            return (
              <DetailRow
                key={key}
                title={title}
                value={done ? 'Done' : 'Pending'}
              />
            );
          })}
        </View>
        <View style={styles.bookingDetailsSection}>
          <View style={styles.bookingSectionHeading}>
            <Feather name="file-text" size={16} color={colors.primary} />
            <Text style={styles.bookingDetailsHeading}>Worker notes</Text>
          </View>
          <Text style={styles.body}>
            {booking.workerNotes || 'No worker notes'}
          </Text>
        </View>
        <View style={styles.bookingDetailsSection}>
          <View style={styles.bookingSectionHeading}>
            <Feather name="activity" size={16} color={colors.primary} />
            <Text style={styles.bookingDetailsHeading}>Work timeline</Text>
          </View>
          {(booking.workSessions || []).map((session, index) => (
            <View
              key={`${session.startedAt}-${index}`}
              style={styles.timelineEntry}
            >
              <Text style={styles.timelineTitle}>
                {index === 0 ? 'Work started' : 'Work resumed'}
              </Text>
              <Text style={styles.body}>
                {formatTimelineTime(session.startedAt)}
              </Text>
              {session.endedAt ? (
                <>
                  <Text style={styles.timelineTitle}>
                    {booking.workStatus === 'Completed' &&
                    index === (booking.workSessions?.length || 0) - 1
                      ? 'Work completed'
                      : 'Work stopped / paused'}
                  </Text>
                  <Text style={styles.body}>
                    {formatTimelineTime(session.endedAt)}
                    {typeof session.durationSeconds === 'number'
                      ? ` · Session duration: ${formatWorkDuration(
                          session.durationSeconds,
                        )}`
                      : ''}
                  </Text>
                </>
              ) : (
                <Text style={styles.checklistDone}>Session active</Text>
              )}
            </View>
          ))}
          {!booking.workSessions?.length && booking.workCompletedAt ? (
            <Text style={styles.body}>
              Work completed: {formatTimelineTime(booking.workCompletedAt)}
            </Text>
          ) : null}
          {!booking.workSessions?.length && !booking.workCompletedAt ? (
            <Text style={styles.body}>No work sessions recorded yet.</Text>
          ) : null}
          <DetailRow
            title="Total working time"
            value={formatWorkDuration(booking.totalWorkingSeconds)}
          />
          {booking.paymentMethod === 'Cash' &&
          booking.paymentStatus === 'Paid' &&
          (booking.cashCollectionStatus === 'Received' ||
            !booking.cashCollectionStatus) ? (
            <View style={styles.bookingDetailActions}>
              <IconActionButton
                accessibilityLabel={
                  receiptState.isLoading
                    ? 'Preparing cash receipt'
                    : 'Download cash receipt PDF'
                }
                icon="download"
                onPress={downloadCashReceipt}
                disabled={receiptState.isLoading}
              />
            </View>
          ) : null}
        </View>
        {booking.status === 'InProgress' ? (
          <View style={styles.bookingDetailsSection}>
            <View style={styles.bookingSectionHeading}>
              <Feather name="shield" size={16} color={colors.primary} />
              <Text style={styles.bookingDetailsHeading}>
                Service completion code
              </Text>
            </View>
            <View style={styles.bookingDetailActions}>
              <IconActionButton
                accessibilityLabel={
                  completionCodeState.isLoading
                    ? 'Generating completion code'
                    : 'Show one-time completion code'
                }
                icon="key"
                onPress={requestCompletionOtp}
                disabled={completionCodeState.isLoading}
              />
            </View>
            {completionCode ? (
              <InfoMessage
                text={`Give this code to your worker: ${completionCode}. It expires in 10 minutes.`}
                variant="success"
              />
            ) : null}
            {satisfactionError ? (
              <InfoMessage text={satisfactionError} variant="error" />
            ) : null}
          </View>
        ) : null}
        {booking.status === 'Completed' ? (
          <View style={styles.bookingDetailsSection}>
            <View style={styles.bookingSectionHeading}>
              <Feather name="check-circle" size={16} color={colors.primary} />
              <Text style={styles.bookingDetailsHeading}>
                Service confirmation
              </Text>
            </View>
            {booking.customerSatisfactionStatus &&
            booking.customerSatisfactionStatus !== 'Pending' ? (
              <Text style={styles.body}>
                {booking.customerSatisfactionStatus === 'Satisfied'
                  ? 'You confirmed that you are satisfied.'
                  : 'You requested follow-up. Contact support to arrange a re-service or report damage.'}
              </Text>
            ) : (
              <>
                <Text style={styles.body}>Are you satisfied with this service?</Text>
                <View style={styles.satisfactionActions}>
                  <IconActionButton
                    accessibilityLabel="Confirm that you are satisfied"
                    icon="thumbs-up"
                    onPress={() => saveSatisfaction('Satisfied')}
                    disabled={satisfactionState.isLoading}
                    variant="primary"
                  />
                  <IconActionButton
                    accessibilityLabel="Request service follow-up"
                    icon="thumbs-down"
                    onPress={() => saveSatisfaction('NeedsFollowUp')}
                    disabled={satisfactionState.isLoading}
                    variant="danger"
                  />
                </View>
              </>
            )}
            {satisfactionError ? (
              <InfoMessage text={satisfactionError} variant="error" />
            ) : null}
          </View>
        ) : null}
        {booking.status === 'Completed' ? (
          booking.customerRating ? (
            <View style={styles.bookingDetailsSection}>
              <View style={styles.bookingSectionHeading}>
                <Feather name="star" size={16} color={colors.primary} />
                <Text style={styles.bookingDetailsHeading}>Your review</Text>
              </View>
              <Text style={styles.reviewStars}>
                {'★'.repeat(booking.customerRating)}
                {'☆'.repeat(5 - booking.customerRating)}
              </Text>
              {booking.customerReview ? (
                <Text style={styles.body}>{booking.customerReview}</Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.reviewForm}>
              <View style={styles.bookingSectionHeading}>
                <Feather name="star" size={16} color={colors.primary} />
                <Text style={styles.bookingDetailsHeading}>
                  Rate this cleaning
                </Text>
              </View>
              <View style={styles.ratingRow}>
                {[1, 2, 3, 4, 5].map(value => (
                  <TouchableOpacity
                    key={value}
                    accessibilityRole="button"
                    accessibilityLabel={`${value} stars`}
                    accessibilityState={{ selected: rating === value }}
                    onPress={() => {
                      setRating(value);
                      setRatingError('');
                    }}
                  >
                    <Text style={styles.ratingStar}>
                      {value <= rating ? '★' : '☆'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <FormFieldError message={ratingError} />
              <TextField
                placeholder="Write a review (optional)"
                value={review}
                onChangeText={setReview}
                multiline
                maxLength={1000}
              />
              {reviewError ? (
                <InfoMessage text={reviewError} variant="error" />
              ) : null}
              <View style={styles.bookingDetailActions}>
                <IconActionButton
                  accessibilityLabel={
                    reviewState.isLoading
                      ? 'Submitting review'
                      : 'Submit review'
                  }
                  icon="star"
                  onPress={saveReview}
                  disabled={reviewState.isLoading}
                  variant="primary"
                />
              </View>
            </View>
          )
        ) : null}
        </>
        ) : null}
      </DetailsSheet>
      {!['Completed', 'Cancelled', 'InProgress'].includes(booking.status) ? (
        <>
          {rescheduling ? (
            <BottomSheet
              visible={rescheduling}
              setVisible={closeReschedule}>
              <View style={styles.rescheduleSheet}>
                <View style={styles.rescheduleHandleContainer}>
                  <View style={styles.rescheduleHandle} />
                </View>
                <View style={styles.rescheduleHeader}>
                  <View style={styles.rescheduleHeaderCopy}>
                    <View style={styles.rescheduleEyebrow}>
                      <Feather
                        name="calendar"
                        size={13}
                        color={colors.primary}
                      />
                      <Text style={styles.rescheduleEyebrow}>
                        RESCHEDULE SERVICE
                      </Text>
                    </View>
                    <Text style={styles.modalTitle}>Update booking</Text>
                    <Text style={styles.rescheduleSubtitle}>
                      Choose a new date and available time.
                    </Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Close reschedule form"
                    onPress={closeReschedule}
                    style={styles.closeButton}
                  >
                    <Feather name="x" size={19} color={colors.ink} />
                  </TouchableOpacity>
                </View>
                <ScrollView
                  style={styles.rescheduleScroll}
                  contentContainerStyle={styles.reschedulePanel}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="none"
                  nestedScrollEnabled
                  automaticallyAdjustKeyboardInsets
                  showsVerticalScrollIndicator={false}
                >
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={
                      rescheduleDate
                        ? `Choose date, ${rescheduleDate}`
                        : 'Choose booking date'
                    }
                    onPress={() => setDatePickerVisible(true)}
                    activeOpacity={0.8}
                    style={styles.rescheduleDateCard}
                  >
                    <View style={styles.rescheduleDateIcon}>
                      <Feather
                        name="calendar"
                        size={19}
                        color={colors.primary}
                      />
                    </View>
                    <View style={styles.rescheduleDateCopy}>
                      <Text style={styles.rescheduleDateLabel}>
                        NEW SERVICE DATE
                      </Text>
                      <Text style={styles.rescheduleDateValue}>
                        {rescheduleDate
                          ? new Intl.DateTimeFormat('en-IN', {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            }).format(new Date(`${rescheduleDate}T00:00:00`))
                          : 'Select a date'}
                      </Text>
                    </View>
                    <Feather
                      name="chevron-right"
                      size={19}
                      color={colors.muted}
                    />
                  </TouchableOpacity>
                  <FormFieldError message={rescheduleDateError} />

                  <View style={styles.rescheduleSlotsSection}>
                    <View style={styles.rescheduleSlotsHeading}>
                      <View style={styles.rescheduleSlotsHeadingCopy}>
                        <Text style={styles.rescheduleSectionTitle}>
                          Service availability
                        </Text>
                        <Text style={styles.rescheduleSectionHint}>
                          {rescheduleDate
                            ? 'Service time is scheduled within your society’s operating hours'
                            : 'Choose a date to check operating hours'}
                        </Text>
                      </View>
                      {availableSlots.length > 0 ? (
                        <View style={styles.rescheduleSlotCount}>
                          <Text style={styles.rescheduleSlotCountText}>
                            Available
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {slotsQuery.isFetching ? (
                      <View style={styles.rescheduleMessageCard}>
                        <LoadingMessage text="Checking service availability..." />
                      </View>
                    ) : slotsQuery.isError ? (
                      <InfoMessage
                        text="Service availability could not be loaded. Please try again."
                        variant="error"
                      />
                    ) : availableSlots.length ? (
                      <InfoMessage text="An available worker from your society will be assigned automatically." />
                    ) : (
                      <View style={styles.rescheduleEmpty}>
                        <View style={styles.rescheduleEmptyIcon}>
                          <Feather
                            name="clock"
                            size={19}
                            color={colors.muted}
                          />
                        </View>
                        <Text style={styles.rescheduleEmptyTitle}>
                          No service hours available
                        </Text>
                        <Text style={styles.rescheduleEmptyText}>
                          Try another date with configured operating hours.
                        </Text>
                      </View>
                    )}
                  </View>
                  {rescheduleError ? (
                    <InfoMessage text={rescheduleError} variant="error" />
                  ) : null}
                </ScrollView>
                <View style={styles.rescheduleFooter}>
                  <ActionButton
                    title={
                      updateState.isLoading ? 'Saving...' : 'Save new date'
                    }
                    onPress={saveReschedule}
                    disabled={
                      !rescheduleDate ||
                      !availableSlots.length ||
                      updateState.isLoading ||
                      slotsQuery.isFetching
                    }
                  />
                </View>
              </View>
            </BottomSheet>
          ) : null}
          <BottomSheet
            visible={datePickerVisible}
            setVisible={setDatePickerVisible}
          >
            <View style={styles.datePicker}>
              <DateTimePicker
                mode="single"
                date={rescheduleDate || new Date()}
                minDate={new Date()}
                styles={dateStyles}
                onChange={({ date }: { date?: DateType }) => {
                  if (date) {
                    const selected = new Date(String(date));
                    setRescheduleDate(
                      `${selected.getFullYear()}-${String(
                        selected.getMonth() + 1,
                      ).padStart(2, '0')}-${String(selected.getDate()).padStart(
                        2,
                        '0',
                      )}`,
                    );
                    setRescheduleError('');
                    setRescheduleDateError('');
                  }
                }}
              />
              <ActionButton
                title="Done"
                onPress={() => setDatePickerVisible(false)}
              />
            </View>
          </BottomSheet>
        </>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  advertisementSheet: {gap: 12, padding: 18, paddingBottom: 28},
  advertisementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  advertisementHeaderLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    color: colors.primary,
  },
  advertisementImage: {width: '100%', height: 180, borderRadius: 12},
  advertisementTitle: {fontSize: 18, fontWeight: '800', color: colors.ink},
  advertisementDescription: {fontSize: 13, lineHeight: 20, color: colors.muted},
  hero: {
    position: 'relative',
    overflow: 'hidden',
    gap: 8,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.primaryDark,
  },
  heroDecoration: {
    position: 'absolute',
    top: -66,
    right: -44,
    width: 188,
    height: 188,
    borderRadius: 88,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  heroEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroEyebrowText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
    color: '#B5E4E2',
  },
  heroTitle: { fontSize: 24, fontWeight: '800', color: colors.white },
  heroSubtitle: {
    marginTop: -4,
    fontSize: 12,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.78)',
  },
  bookButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 6,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  bookButtonText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  heroButtonPressed: { opacity: 0.8 },
  assetsButton: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  assetsButtonPressed: { opacity: 0.8 },
  assetsIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  assetsCopy: { flex: 1, gap: 4 },
  assetsTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  assetsSubtitle: { fontSize: 10, color: colors.muted },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionCaption: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: colors.muted,
  },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statEntrance: {width: '48%'},
  statTile: {
    width: '100%',
    minHeight: 88,
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 16,
  },
  statTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  statNumber: { fontSize: 20, fontWeight: '900', color: colors.ink },
  statLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  upcomingHeading: { gap: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  viewAllButton: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  link: { fontSize: 14, fontWeight: '700', color: colors.primary },
  emptyCard: { alignItems: 'flex-start', borderRadius: 12 },
  emptyIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  bookingPreview: {
    gap: 0,
    overflow: 'hidden',
    padding: 0,
    borderRadius: 18,
    borderColor: colors.border,
  },
  bookingSummary: {gap: 14, padding: 16},
  bookingCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bookingServiceIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
  },
  bookingServiceCopy: { flex: 1, minWidth: 0, gap: 4 },
  trialBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FFF1CC',
    color: '#8A4B08',
    fontSize: 9,
    fontWeight: '800',
  },
  bookingCar: { fontSize: 12, color: colors.muted },
  statusBadge: {
    maxWidth: 100,
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 1000,
  },
  statusBadgeComplete: { backgroundColor: '#E8F5EE' },
  statusBadgeCancelled: { backgroundColor: '#FDECEA' },
  statusBadgeActive: { backgroundColor: '#EAF0FF' },
  statusBadgeUpcoming: { backgroundColor: colors.paleBlue },
  statusBadgeText: { fontSize: 10, fontWeight: '800', textAlign: 'center' },
  statusTextComplete: { color: colors.success },
  statusTextCancelled: { color: colors.danger },
  statusTextActive: { color: '#526BC4' },
  statusTextUpcoming: { color: colors.primaryDark },
  bookingMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bookingMetaIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
  },
  bookingMetaCopy: { flex: 1, minWidth: 0, gap: 2 },
  bookingMetaLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.muted,
  },
  bookingMetaValue: { fontSize: 12, fontWeight: '600', color: colors.ink },
  bookingCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  bookingAmountGroup: { flex: 1, minWidth: 0, gap: 2 },
  bookingAmount: { fontSize: 16, fontWeight: '900', color: colors.primaryDark },
  bookingPaymentStatus: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.muted,
  },
  manageLink: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: 14,
    backgroundColor: colors.surfaceMuted,
  },
  manageLinkText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, flex: 1 },
  bookingWorkStatus: {
    flexShrink: 1,
    textAlign: 'right',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F1F6F7',
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  emptyAction: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emptyActionText: { fontSize: 14, fontWeight: '800', color: colors.primary },
  body: { fontSize: 14, lineHeight: 20, color: colors.muted },
  reschedulePanel: {
    gap: 16,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
  },
  rescheduleScroll: { flexShrink: 1 },
  rescheduleSheet: {
    maxHeight: '92%',
    overflow: 'hidden',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: colors.white,
    paddingTop: 8,
  },
  rescheduleHandleContainer: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 8,
  },
  rescheduleHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  rescheduleHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  rescheduleHeaderCopy: { flex: 1, gap: 4 },
  rescheduleEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  rescheduleEyebrowText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.primary,
  },
  rescheduleSubtitle: { fontSize: 12, lineHeight: 18, color: colors.muted },
  rescheduleDateCard: {
    minHeight: 80,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
  },
  rescheduleDateCardPressed: { opacity: 0.8 },
  rescheduleDateIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  rescheduleDateCopy: { flex: 1, gap: 6 },
  rescheduleDateLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.muted,
  },
  rescheduleDateValue: { fontSize: 14, fontWeight: '800', color: colors.ink },
  rescheduleSlotsSection: { gap: 12 },
  rescheduleSlotsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rescheduleSlotsHeadingCopy: { flex: 1, gap: 4 },
  rescheduleSectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  rescheduleSectionHint: { fontSize: 12, lineHeight: 16, color: colors.muted },
  rescheduleSlotCount: {
    minWidth: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#E8F4F4',
  },
  rescheduleSlotCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  rescheduleMessageCard: {
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  slotList: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rescheduleSlot: {
    width: '48%',
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  rescheduleSlotSelected: {
    borderColor: colors.primary,
    backgroundColor: '#F0F9F8',
  },
  rescheduleSlotPressed: { opacity: 0.8 },
  rescheduleSlotIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  rescheduleSlotIconSelected: { backgroundColor: '#DFF1EF' },
  rescheduleSlotCopy: { flex: 1, minWidth: 0, gap: 4 },
  rescheduleSlotTime: { fontSize: 12, fontWeight: '800', color: colors.ink },
  rescheduleSlotTimeSelected: { color: colors.primaryDark },
  rescheduleSlotEnd: { fontSize: 10, color: colors.muted },
  rescheduleEmpty: {
    alignItems: 'center',
    gap: 6,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  rescheduleEmptyIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  rescheduleEmptyTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  rescheduleEmptyText: {
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  rescheduleFooter: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.white,
  },
  photoRow: { flexDirection: 'row', gap: 10 },
  carImage: {
    width: '100%',
    height: 150,
    borderRadius: 10,
    backgroundColor: colors.canvas,
    marginBottom: 8,
  },
  photoItem: { flex: 1, gap: 4 },
  photo: { width: '100%', height: 110, borderRadius: 12 },
  photoPlaceholder: {
    height: 110,
    textAlign: 'center',
    textAlignVertical: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    color: colors.muted,
    fontSize: 12,
  },
  checklistDone: { fontSize: 14, fontWeight: '700', color: colors.success },
  ratingRow: { flexDirection: 'row', gap: 6 },
  ratingStar: { fontSize: 28, color: colors.primary },
  reviewForm: {
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
  },
  reviewStars: { fontSize: 24, letterSpacing: 2, color: colors.primary },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  detailRow: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E1E9EE',
  },
  detailLabel: { flex: 1, fontSize: 12, color: colors.muted },
  detailValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    color: colors.ink,
    fontWeight: '700',
  },
  bookingDetailHero: {
    gap: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
  },
  bookingDetailHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bookingDetailHeroIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  bookingDetailHeroCopy: { flex: 1, minWidth: 0, gap: 4 },
  bookingDetailHeroTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.ink,
  },
  bookingDetailDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
  },
  bookingDetailHeroFooter: { flexDirection: 'row', gap: 12 },
  bookingHeroMetric: { flex: 1, minWidth: 0, gap: 4 },
  timezoneHint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timezoneText: { fontSize: 10, color: colors.muted },
  bookingDetailsSection: {
    gap: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
  },
  bookingSectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  bookingDetailActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 10,
  },
  satisfactionActions: {flexDirection: 'row', gap: 10},
  bookingDetailsHeading: { fontSize: 14, fontWeight: '800', color: colors.ink },
  vehicleDetailImage: {
    width: '100%',
    height: 150,
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  workerIdentity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  workerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.canvas,
  },
  workerAvatarPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paleBlue,
  },
  workerName: { fontSize: 14, fontWeight: '700', color: colors.ink },
  timelineEntry: {
    gap: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E1E9EE',
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  timelineTitle: { fontSize: 12, fontWeight: '800', color: colors.ink },
  datePicker: {
    backgroundColor: colors.white,
    padding: 18,
    borderRadius: 12,
    gap: 12,
  },
});

export default CustomerHomeScreen;
