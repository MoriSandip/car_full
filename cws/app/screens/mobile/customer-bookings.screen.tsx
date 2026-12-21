import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
} from 'react-native';
import {BottomSheet} from '../../components/bottomSheet/BottomSheet';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import {
  ActionButton,
  Card,
  colors,
  FilterBottomSheet,
  InfoMessage,
  ListItemEntrance,
  Page,
  SearchFilterBar,
  SegmentedTabs,
} from '../../components/mobile/ui';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';
import DateTimePicker, {
  DateType,
} from 'react-native-ui-datepicker';
import {
  useCancelMonthlyBookingReminderMutation,
  useCreateMonthlyBookingReminderMutation,
  useGetMyBookingsQuery,
  useGetMyCarsQuery,
  useGetMyMonthlyBookingRemindersQuery,
  useGetMyScheduleOffersQuery,
  type MonthlyBookingReminder,
} from '../../store/customer.api';
import { BookingPreview } from './customer-home.screen';
import { Booking, Car, RelatedEntity } from '../../store/types';
import { StackScreenProps } from '@react-navigation/stack';
import { NavigatorParamList } from '../../navigators/navigation-route';
import { useGetMyCompanyFeaturesQuery } from '../../store/company.api';

type Props = StackScreenProps<
  NavigatorParamList,
  'CustomerBookings' | 'CustomerScheduleRequests'
> & {
  initialTab?: 'Requests';
};

const idOf = (value: RelatedEntity) =>
  typeof value === 'string' ? value : value?._id || '';

const carTitle = (car: Car) =>
  [car.registrationNumber, [car.make, car.model].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(' · ') || 'My car';

const CustomerBookingsScreen = ({ navigation, initialTab }: Props) => {
  const { data: featureResponse } = useGetMyCompanyFeaturesQuery();
  const canLoadSocietyData = featureResponse?.data.features.societies === true;
  const [page, setPage] = useState(1);
  const [bookingType, setBookingType] = useState<
    'all' | 'Individual' | 'Membership' | 'Requests'
  >(initialTab ?? 'all');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const {
    currentData: data,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetMyBookingsQuery({
    page,
    limit: 20,
    ...(bookingType === 'all' || bookingType === 'Requests'
      ? {}
      : {paymentType: bookingType}),
  });
  const scheduleOffersQuery = useGetMyScheduleOffersQuery();
  const carsQuery = useGetMyCarsQuery(undefined, {
    skip: !canLoadSocietyData,
  });
  const [selectedCarId, setSelectedCarId] = useState('all');
  const [draftCarId, setDraftCarId] = useState(selectedCarId);
  const [filterVisible, setFilterVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [monthlyReminderBooking, setMonthlyReminderBooking] =
    useState<Booking | null>(null);
  const [monthlyReminderEndDate, setMonthlyReminderEndDate] = useState('');
  const [monthlyReminderError, setMonthlyReminderError] = useState('');
  const [stoppingReminderId, setStoppingReminderId] = useState<string | null>(
    null,
  );
  const [monthlyReminderEndDateError, setMonthlyReminderEndDateError] =
    useState('');
  const [monthlyReminderDatePickerVisible, setMonthlyReminderDatePickerVisible] =
    useState(false);
  useEffect(() => {
    const next = data?.data ?? [];
    setBookings(previous =>
      page === 1
        ? next
        : [
            ...previous,
            ...next.filter(
              item =>
                !previous.some(existing => existing._id === item._id),
            ),
          ],
    );
  }, [data?.data, page]);
  const selectBookingType = (
    type: 'all' | 'Individual' | 'Membership' | 'Requests',
  ) => {
    if (type === bookingType) return;
    setBookingType(type);
    setPage(1);
    setBookings([]);
  };
  const remindersQuery = useGetMyMonthlyBookingRemindersQuery();
  const [createMonthlyReminder, createReminderState] =
    useCreateMonthlyBookingReminderMutation();
  const [cancelMonthlyReminder, cancelReminderState] =
    useCancelMonthlyBookingReminderMutation();
  const reminders = useMemo(
    () => remindersQuery.data?.data ?? [],
    [remindersQuery.data?.data],
  );
  const cars = useMemo(
    () => carsQuery.data?.data ?? [],
    [carsQuery.data?.data],
  );
  const activeCar = cars.find(car => car._id === selectedCarId);
  const activeCarLabel =
    selectedCarId === 'all'
      ? 'All cars'
      : activeCar
      ? carTitle(activeCar)
      : 'Selected car';
  const historyBookings = useMemo(
    () =>
      selectedCarId === 'all'
        ? bookings
        : bookings.filter(booking => idOf(booking.carId) === selectedCarId),
    [bookings, selectedCarId],
  );
  const visibleBookings = useMemo(() => {
    const term = search.trim().toLowerCase();
    const base =
      bookingType === 'Requests'
        ? historyBookings.filter(booking => Boolean(booking.scheduleOffer))
        : historyBookings;
    if (!term) return base;
    return base.filter(booking => {
      const car = cars.find(item => item._id === idOf(booking.carId));
      const searchableText = [
        booking.serviceNameSnapshot,
        booking.bookingDate,
        booking.bookingTime,
        booking.status,
        booking.paymentStatus,
        booking.paymentMethod,
        car ? carTitle(car) : idOf(booking.carId),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchableText.includes(term);
    });
  }, [cars, historyBookings, search, bookingType]);
  const refreshPage = () => {
    setIsPullRefreshing(true);
    setRefreshError(false);
    Promise.all([
      refetch(),
      scheduleOffersQuery.refetch(),
      ...(canLoadSocietyData ? [carsQuery.refetch()] : []),
      remindersQuery.refetch(),
    ])
      .then(results =>
        setRefreshError(results.some(result => 'error' in result)),
      )
      .catch(() => setRefreshError(true))
      .finally(() => setIsPullRefreshing(false));
  };
  const formatDate = (date: string) =>
    new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  const saveMonthlyReminder = async () => {
    setMonthlyReminderEndDateError('');
    if (!monthlyReminderBooking || !monthlyReminderEndDate) {
      setMonthlyReminderEndDateError('Choose an end date for monthly reminders.');
      return;
    }
    setMonthlyReminderError('');
    try {
      await createMonthlyReminder({
        bookingId: monthlyReminderBooking._id,
        endDate: monthlyReminderEndDate,
      }).unwrap();
      setMonthlyReminderBooking(null);
      setMonthlyReminderEndDate('');
      setMonthlyReminderEndDateError('');
    } catch (error) {
      const response = error as {data?: {message?: string}};
      setMonthlyReminderError(
        response.data?.message || 'Unable to set monthly reminders.',
      );
    }
  };
  const closeMonthlyReminder = () => {
    setMonthlyReminderBooking(null);
    setMonthlyReminderEndDate('');
    setMonthlyReminderError('');
    setMonthlyReminderEndDateError('');
  };
  const stopMonthlyReminder = async (id: string) => {
    setMonthlyReminderError('');
    setStoppingReminderId(id);
    try {
      await cancelMonthlyReminder(id).unwrap();
    } catch (error) {
      const response = error as {data?: {message?: string}};
      setMonthlyReminderError(
        response.data?.message || 'Unable to stop monthly reminders.',
      );
    } finally {
      setStoppingReminderId(null);
    }
  };

  return (
    <Page
      listData={
        bookingType === 'Requests'
          ? (scheduleOffersQuery.data?.data ?? []).filter(
              booking => booking.scheduleOffer?.status === 'Pending',
            )
          : isLoading || isError
            ? []
            : visibleBookings
      }
      isLoading={
        bookingType === 'Requests'
          ? scheduleOffersQuery.isLoading
          : isLoading
      }
      isFetching={
        bookingType === 'Requests'
          ? scheduleOffersQuery.isFetching
          : isFetching
      }
      onEndReached={() => {
        const totalPages = data?.meta?.totalPage ?? 1;
        if (!isFetching && page < totalPages) {
          setPage(current => current + 1);
        }
      }}
      isError={
        bookingType === 'Requests' ? scheduleOffersQuery.isError : isError
      }
      errorMessage={
        bookingType === 'Requests'
          ? 'Could not load schedule requests. Please retry.'
          : 'Could not load your bookings. Please retry.'
      }
      emptyTitle={
        bookings.length === 0
          ? bookingType === 'all'
            ? 'No bookings yet'
            : bookingType === 'Individual'
              ? 'No single wash bookings yet'
              : bookingType === 'Membership'
                ? 'No membership wash bookings yet'
                : 'No schedule requests'
          : 'No matching bookings'
      }
      emptyMessage={
        bookings.length === 0
          ? 'Book a wash and your appointments and updates will appear here.'
          : 'Try another vehicle or reset the filter.'
      }
      emptyAction={
        bookings.length === 0 ? (
          <ActionButton
            title="Book your first wash"
            onPress={() =>
              navigation.navigate('CustomerMain', { screen: 'CustomerBooking' })
            }
          />
        ) : (
          <ActionButton
            title="Clear filters"
            onPress={() => {
              setSelectedCarId('all');
              setDraftCarId('all');
              setSearch('');
            }}
          />
        )
      }
      listKeyExtractor={booking => booking._id}
      renderListItem={({ item, index }) => (
        <BookingPreview
          booking={item}
          entranceIndex={index}
          onMonthlyReminder={
            reminders.some(
              reminder =>
                reminder.status === 'Active' &&
                reminder.sourceBookingId === item._id,
            )
              ? undefined
              : setMonthlyReminderBooking
          }
        />
      )}
      refreshControl={
        <RefreshControl
          refreshing={isPullRefreshing}
          onRefresh={refreshPage}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <SearchFilterBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search bookings"
        filterAccessibilityLabel={`Filter bookings, currently ${activeCarLabel}`}
        hasActiveFilters={
          selectedCarId !== 'all' || bookingType !== 'all'
        }
        onFilterPress={() => {
          setDraftCarId(selectedCarId);
          setFilterVisible(true);
        }}
      />
      <SegmentedTabs
        active={bookingType}
        tabs={[
          {value: 'all', label: 'All washes', icon: 'list'},
          {value: 'Individual', label: 'Single wash', icon: 'droplet'},
          {value: 'Membership', label: 'Membership', icon: 'award'},
          {value: 'Requests', label: 'Requests', icon: 'bell'},
        ]}
        onChange={value => {
          if (
            value === 'all' ||
            value === 'Individual' ||
            value === 'Membership' ||
            value === 'Requests'
          ) {
            selectBookingType(value);
          }
        }}
      />
      <Card style={styles.reminderCard}>
        <Text style={styles.reminderTitle}>Monthly rebooking reminders</Text>
        <Text style={styles.reminderCopy}>
          We email you 24 hours before the next monthly date. You still book and
          pay separately.
        </Text>
        {remindersQuery.isError ? (
          <InfoMessage
            text="Monthly reminders could not be loaded. Pull down to retry."
            variant="error"
          />
        ) : reminders.filter(item => item.status === 'Active').length === 0 ? (
          <Text style={styles.reminderCopy}>No active monthly reminders.</Text>
        ) : (
          reminders
            .filter(item => item.status === 'Active')
            .map((reminder: MonthlyBookingReminder, index) => (
              <ListItemEntrance key={reminder._id} index={index}>
                <View style={styles.reminderRow}>
                  <View style={styles.reminderDetails}>
                    <Text style={styles.reminderTitle}>
                      {reminder.serviceNameSnapshot}
                    </Text>
                    <Text style={styles.reminderCopy}>
                      Next: {formatDate(reminder.nextOccurrenceDate)} · ends{' '}
                      {formatDate(reminder.endDate)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: cancelReminderState.isLoading,
                      busy:
                        stoppingReminderId === reminder._id &&
                        cancelReminderState.isLoading,
                    }}
                    disabled={cancelReminderState.isLoading}
                    onPress={() => stopMonthlyReminder(reminder._id)}
                    style={styles.stopReminderButton}
                  >
                    {stoppingReminderId === reminder._id &&
                    cancelReminderState.isLoading ? (
                      <MotionAwareActivityIndicator color={colors.danger} />
                    ) : (
                      <Text style={styles.stopReminderText}>Stop</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ListItemEntrance>
            ))
        )}
        {monthlyReminderError ? (
          <InfoMessage text={monthlyReminderError} variant="error" />
        ) : null}
      </Card>
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilterText}>{activeCarLabel}</Text>
        </View>
      </View>
      <FilterBottomSheet
        visible={filterVisible}
        setVisible={setFilterVisible}
        title="Filter bookings"
        subtitle="Choose which vehicle’s bookings to show"
        groups={[
          {
            key: 'car',
            title: 'Vehicle',
            value: draftCarId,
            defaultValue: 'all',
            options: [
              { label: `All cars (${bookings.length})`, value: 'all' },
              ...cars.map(car => ({
                label: `${car.registrationNumber || carTitle(car)} (${
                  bookings.filter(booking => idOf(booking.carId) === car._id)
                    .length
                })`,
                value: car._id,
              })),
            ],
            onChange: setDraftCarId,
          },
        ]}
        onApply={() => setSelectedCarId(draftCarId)}
        onReset={() => setSelectedCarId('all')}
      />
      <BottomSheet
        visible={Boolean(monthlyReminderBooking)}
        setVisible={visible => {
          if (!visible) closeMonthlyReminder();
        }}
        onClose={closeMonthlyReminder}
      >
            <ScrollView
              style={styles.reminderScroll}
              contentContainerStyle={styles.reminderModal}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.modalTitle}>
                Set monthly rebooking reminders
              </Text>
              <Text style={styles.reminderCopy}>
                We’ll email you 24 hours before each monthly date to remind you
                to book. No booking or payment will be created.
              </Text>
              <ActionButton
                title={
                  monthlyReminderEndDate || 'Choose end date'
                }
                variant="secondary"
                onPress={() => setMonthlyReminderDatePickerVisible(true)}
              />
              {monthlyReminderEndDateError ? (
                <InfoMessage
                  text={monthlyReminderEndDateError}
                  variant="error"
                />
              ) : null}
              {monthlyReminderError ? (
                <InfoMessage text={monthlyReminderError} variant="error" />
              ) : null}
              <ActionButton
                title={
                  createReminderState.isLoading ? 'Saving...' : 'Set reminders'
                }
                onPress={saveMonthlyReminder}
                disabled={
                  createReminderState.isLoading
                }
              />
              <ActionButton
                title="Cancel"
                variant="secondary"
                onPress={() => {
                  closeMonthlyReminder();
                }}
                disabled={createReminderState.isLoading}
              />
            </ScrollView>
      </BottomSheet>
      <BottomSheet
        visible={monthlyReminderDatePickerVisible}
        setVisible={setMonthlyReminderDatePickerVisible}
      >
        <View style={styles.reminderDatePicker}>
          <DateTimePicker
            mode="single"
            date={monthlyReminderEndDate || new Date()}
            onChange={({date}: {date?: DateType}) => {
              if (!date) return;
              const selected = new Date(String(date));
              const value = `${selected.getFullYear()}-${String(
                selected.getMonth() + 1,
              ).padStart(2, '0')}-${String(selected.getDate()).padStart(
                2,
                '0',
              )}`;
              setMonthlyReminderEndDate(value);
              setMonthlyReminderEndDateError('');
            }}
          />
          <ActionButton
            title="Done"
            onPress={() => setMonthlyReminderDatePickerVisible(false)}
          />
        </View>
      </BottomSheet>
      {refreshError ? (
        <InfoMessage
          text="Some booking details could not be refreshed. Pull down to try again."
          variant="error"
        />
      ) : null}
     
    </Page>
  );
};

const styles = StyleSheet.create({
  reminderCard: {gap: 10, borderRadius: 8, padding: 12},
  reminderTitle: {fontSize: 14, fontWeight: '800', color: colors.ink},
  reminderCopy: {fontSize: 12, lineHeight: 18, color: colors.muted},
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  reminderDetails: {flex: 1, gap: 4},
  stopReminderButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#000000',
  },
  stopReminderText: {fontSize: 12, fontWeight: '800', color: colors.white},
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  modalKeyboardAvoiding: {flex: 1},
  reminderScroll: {flexGrow: 0, maxHeight: '90%'},
  reminderModal: {
    gap: 14,
    padding: 22,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: colors.white,
    flexGrow: 1,
  },
  reminderDatePicker: {padding: 12},
  modalTitle: {fontSize: 18, fontWeight: '800', color: colors.ink},
  endDateInput: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    color: colors.ink,
  },
  activeFilters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activeFilterLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  activeFilterChip: {
    maxWidth: '80%',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  emptyCopy: { fontSize: 14, lineHeight: 20, color: colors.muted },
  emptyCard: { alignItems: 'flex-start', gap: 12, borderRadius: 8, padding: 12 },
  emptyIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  emptyAction: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#000000',
  },
  emptyActionText: { fontSize: 14, fontWeight: '800', color: colors.white },
});

export default CustomerBookingsScreen;
