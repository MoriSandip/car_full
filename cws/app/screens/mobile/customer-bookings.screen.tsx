import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,

  RefreshControl,
  ScrollView,
  Platform,
  StyleSheet,
<<<<<<< HEAD



=======
  Text,
  View,
>>>>>>> 85c1ddb (new_Changes)
} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedPressable as Pressable, ThemedTextInput as TextInput } from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  FilterBottomSheet,
  InfoMessage,
<<<<<<< HEAD
=======
  ListItemEntrance,
  LoadingSkeleton,
>>>>>>> 85c1ddb (new_Changes)
  Page,
  SearchFilterBar,
  TextField,
} from '../../components/mobile/ui';
import {
  useCancelMonthlyBookingReminderMutation,
  useCreateMonthlyBookingReminderMutation,
  useGetMyBookingsQuery,
  useGetMyCarsQuery,
  useGetMyMonthlyBookingRemindersQuery,
  type MonthlyBookingReminder,
} from '../../store/customer.api';
import { BookingPreview } from './customer-home.screen';
import { Booking, Car, RelatedEntity } from '../../store/types';
import { StackScreenProps } from '@react-navigation/stack';
import { NavigatorParamList } from '../../navigators/navigation-route';
import { useGetMyCompanyFeaturesQuery } from '../../store/company.api';
import {useReducedMotion} from '../../components/mobile/motion';

type Props = StackScreenProps<NavigatorParamList, 'CustomerBookings'>;

const idOf = (value: RelatedEntity) =>
  typeof value === 'string' ? value : value?._id || '';

const carTitle = (car: Car) =>
  [car.registrationNumber, [car.make, car.model].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(' · ') || 'My car';

const CustomerBookingsScreen = ({ navigation }: Props) => {
  const reduceMotion = useReducedMotion();
  const { data: featureResponse } = useGetMyCompanyFeaturesQuery();
  const canLoadSocietyData = featureResponse?.data.features.societies === true;
  const [page, setPage] = useState(1);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const { data, isLoading, isFetching, isError, refetch } =
    useGetMyBookingsQuery({ page, limit: 20 });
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
  const remindersQuery = useGetMyMonthlyBookingRemindersQuery();
  const [createMonthlyReminder, createReminderState] =
    useCreateMonthlyBookingReminderMutation();
  const [cancelMonthlyReminder] = useCancelMonthlyBookingReminderMutation();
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
    if (!term) return historyBookings;
    return historyBookings.filter(booking => {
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
  }, [cars, historyBookings, search]);
  const refreshPage = () => {
    setIsPullRefreshing(true);
    setRefreshError(false);
    Promise.all([
      refetch(),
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
    if (!monthlyReminderBooking || !monthlyReminderEndDate) {
      setMonthlyReminderError('Choose an end date for monthly reminders.');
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
    } catch (error) {
      const response = error as {data?: {message?: string}};
      setMonthlyReminderError(
        response.data?.message || 'Unable to set monthly reminders.',
      );
    }
  };
  const stopMonthlyReminder = async (id: string) => {
    setMonthlyReminderError('');
    try {
      await cancelMonthlyReminder(id).unwrap();
    } catch (error) {
      const response = error as {data?: {message?: string}};
      setMonthlyReminderError(
        response.data?.message || 'Unable to stop monthly reminders.',
      );
    }
  };

  return (
    <Page
      listData={isLoading || isError ? [] : visibleBookings}
      isLoading={isLoading}
      onEndReached={() => {
        const totalPages = data?.meta?.totalPage ?? 1;
        if (!isFetching && page < totalPages) {
          setPage(current => current + 1);
        }
      }}
      isError={isError}
      errorMessage="Could not load your bookings. Please retry."
      emptyTitle={
        bookings.length === 0 ? 'No bookings yet' : 'No matching bookings'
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
        hasActiveFilters={selectedCarId !== 'all'}
        onFilterPress={() => {
          setDraftCarId(selectedCarId);
          setFilterVisible(true);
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
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => stopMonthlyReminder(reminder._id)}
                    style={styles.stopReminderButton}
                  >
                    <Text style={styles.stopReminderText}>Stop</Text>
                  </Pressable>
                </View>
<<<<<<< HEAD
                <Pressable
                  accessibilityRole="button"
                  onPress={() => stopMonthlyReminder(reminder._id)}
                  style={styles.stopReminderButton}>
                  <Text style={styles.stopReminder}>Stop</Text>
                </Pressable>
              </View>
=======
              </ListItemEntrance>
>>>>>>> 85c1ddb (new_Changes)
            ))
        )}
        {monthlyReminderError ? (
          <InfoMessage text={monthlyReminderError} variant="error" />
        ) : null}
      </Card>
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilter}>{activeCarLabel}</Text>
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
      <Modal
        visible={Boolean(monthlyReminderBooking)}
        transparent
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={() => {
          setMonthlyReminderBooking(null);
          setMonthlyReminderError('');
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalKeyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalBackdrop}>
            <ScrollView
              style={styles.reminderScroll}
              contentContainerStyle={styles.reminderModal}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={
                Platform.OS === 'ios' ? 'interactive' : 'on-drag'
              }
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.modalTitle}>
                Set monthly rebooking reminders
              </Text>
              <Text style={styles.reminderCopy}>
                We’ll email you 24 hours before each monthly date to remind you
                to book. No booking or payment will be created.
              </Text>
              <TextField
                accessibilityLabel="Last reminder date"
                value={monthlyReminderEndDate}
                onChangeText={setMonthlyReminderEndDate}
                placeholder="End date (YYYY-MM-DD)"
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                style={styles.endDateInput}
              />
              {monthlyReminderError ? (
                <InfoMessage text={monthlyReminderError} variant="error" />
              ) : null}
              <ActionButton
                title={
                  createReminderState.isLoading ? 'Saving...' : 'Set reminders'
                }
                onPress={saveMonthlyReminder}
                disabled={
                  createReminderState.isLoading || !monthlyReminderEndDate
                }
              />
              <ActionButton
                title="Cancel"
                variant="secondary"
                onPress={() => {
                  setMonthlyReminderBooking(null);
                  setMonthlyReminderError('');
                }}
                disabled={createReminderState.isLoading}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {refreshError ? (
        <InfoMessage
          text="Some booking details could not be refreshed. Pull down to try again."
          variant="error"
        />
      ) : null}
      {historyBookings.length === 0 ? (
        <Card style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Feather name="truck" size={21} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>No washes for this car yet</Text>
          <Text style={styles.emptyCopy}>
            Book a wash for this vehicle to see its schedule and cleaning
            history here.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('CustomerMain', { screen: 'CustomerBooking' })
            }
            style={styles.emptyAction}
          >
            <Text style={styles.emptyAction}>Book a wash</Text>
            <Feather name="arrow-right" size={16} color={colors.white} />
          </Pressable>
        </Card>
      ) : null}
    </Page>
  );
};

const styles = StyleSheet.create({
  reminderCard: {gap: 10, borderRadius: 12},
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
  reminderDetails: {flex: 1, gap: 3},
  stopReminderButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.paleBlue,
  },
  stopReminderText: {fontSize: 12, fontWeight: '800', color: colors.primaryDark},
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
  modalTitle: {fontSize: 18, fontWeight: '800', color: colors.ink},
  endDateInput: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    color: colors.ink,
  },
  activeFilters: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  activeFilterLabel: { fontSize: 11, fontWeight: '600', color: colors.muted },
  activeFilterChip: {
    maxWidth: '80%',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  emptyCopy: { fontSize: 13, lineHeight: 19, color: colors.muted },
  emptyCard: { alignItems: 'flex-start', gap: 12, borderRadius: 12 },
  emptyIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  emptyAction: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 15,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  emptyActionText: { fontSize: 13, fontWeight: '800', color: colors.white },
});

export default CustomerBookingsScreen;
