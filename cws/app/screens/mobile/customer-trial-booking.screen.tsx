import React, {useMemo, useState} from 'react';
import {ScrollView, StyleSheet} from 'react-native';
import {StackScreenProps} from '@react-navigation/stack';

import {
  ActionButton,
  Card,
  colors,
  InfoMessage,
  Page,
  PageTitle,
  showGlobalAlert,
  TextField,
} from '../../components/mobile/ui';
import {
  useCreateFreeTrialBookingMutation,
  useGetFreeTrialAvailabilityQuery,
  useGetFreeTrialOptionsQuery,
  useGetFreeTrialStatusQuery,
  type FreeTrialSocietyOption,
} from '../../store/customer.api';
import {NavigatorParamList} from '../../navigators/navigation-route';
import {ThemedText as Text, ThemedTouchableOpacity as TouchableOpacity, ThemedView as View} from '../../components/mobile/themed';
import {isValidBookingDateKey} from '../../utils/booking-date-range';

type Props = StackScreenProps<NavigatorParamList, 'CustomerTrialBooking'>;

const errorText = (error: unknown) => {
  const value = error as {data?: {message?: string}; message?: string};
  return value.data?.message || value.message || 'Could not book the introductory wash.';
};

const getMinimumBookingDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: string) =>
    parts.find(part => part.type === type)?.value || '';
  const date = new Date(
    `${value('year')}-${value('month')}-${value('day')}T00:00:00.000Z`,
  );
  date.setUTCDate(date.getUTCDate() + 4);
  return date.toISOString().slice(0, 10);
};

const isSelectableTrialDate = (value: string) =>
  isValidBookingDateKey(value) && value >= getMinimumBookingDate();

const CustomerTrialBookingScreen = ({navigation}: Props) => {
  const [selectedSocietyId, setSelectedSocietyId] = useState('');
  const [selectedCarId, setSelectedCarId] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('');
  const [error, setError] = useState('');
  const {data: optionsResponse, isLoading, isError, refetch} =
    useGetFreeTrialOptionsQuery();
  const {
    data: trialStatusResponse,
    isLoading: isLoadingTrialStatus,
    isError: isTrialStatusError,
    refetch: refetchTrialStatus,
  } = useGetFreeTrialStatusQuery(undefined, {
    pollingInterval: 30_000,
    refetchOnMountOrArgChange: true,
  });
  const [createBooking, {isLoading: isCreating}] =
    useCreateFreeTrialBookingMutation();
  const societies = optionsResponse?.data ?? [];
  const selectedSociety = societies.find(
    (society: FreeTrialSocietyOption) =>
      society.societyId === selectedSocietyId,
  );
  const selectedCar = selectedSociety?.cars.find(
    car => car._id === selectedCarId,
  );
  const {
    data: availabilityResponse,
    isFetching: isLoadingSlots,
    isError: isSlotsError,
  } = useGetFreeTrialAvailabilityQuery(
    {carId: selectedCarId, date: bookingDate},
    {skip: !selectedCarId || !isSelectableTrialDate(bookingDate)},
  );
  const slots = useMemo(
    () => availabilityResponse?.data ?? [],
    [availabilityResponse],
  );

  if (isLoadingTrialStatus) {
    return (
      <Page>
        <InfoMessage text="Checking trial eligibility…" />
      </Page>
    );
  }
  if (isTrialStatusError) {
    return (
      <Page>
        <InfoMessage
          text="Trial eligibility could not be confirmed."
          variant="error"
        />
        <ActionButton
          title="Try again"
          onPress={() => {
            refetchTrialStatus();
          }}
          variant="secondary"
        />
      </Page>
    );
  }
  if (trialStatusResponse?.data.trialUsed) {
    return (
      <Page>
        <InfoMessage text="This one-time introductory trial has already been used." />
      </Page>
    );
  }

  const submit = async () => {
    if (!selectedSociety?.trialAvailable || !selectedCar?.eligible) return;
    setError('');
    if (!isSelectableTrialDate(bookingDate)) {
      setError(`Choose a valid service date on or after ${getMinimumBookingDate()}.`);
      return;
    }
    try {
      await createBooking({
        carId: selectedCarId,
        bookingDate,
        bookingTime,
      }).unwrap();
      showGlobalAlert(
        'Trial requested',
        `The wash is free. The ₹${selectedSociety.travelFee ?? 0} travel fee is payable in cash after service.`,
        [{text: 'OK', onPress: () => navigation.goBack()}],
      );
    } catch (requestError) {
      setError(errorText(requestError));
    }
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content}>
        <InfoMessage
          text="Book at least 4 days ahead. The wash is free; a society-specific travel fee is collected in cash after service. Each registered phone number and vehicle can use one trial."
        />
        <PageTitle
          title="Introductory trial"
          subtitle="One free wash for an eligible customer and vehicle"
        />
        {isLoading ? (
          <InfoMessage text="Checking society and vehicle eligibility…" />
        ) : isError ? (
          <>
            <InfoMessage text="Trial eligibility could not be loaded." variant="error" />
            <ActionButton
              title="Try again"
              onPress={() => {
                refetch();
              }}
              variant="secondary"
            />
          </>
        ) : societies.length === 0 ? (
          <InfoMessage
            text="Add a society, flat, and vehicle to your account before booking a trial."
          />
        ) : (
          <>
            <Card style={styles.section}>
              <Text style={styles.heading}>Choose your society</Text>
              {societies.map((society: FreeTrialSocietyOption) => (
                <TouchableOpacity
                  key={society.societyId}
                  accessibilityRole="button"
                  onPress={() => {
                    setSelectedSocietyId(society.societyId);
                    setSelectedCarId('');
                    setBookingDate('');
                    setBookingTime('');
                  }}
                  style={[
                    styles.choice,
                    selectedSocietyId === society.societyId && styles.selected,
                  ]}>
                  <Text style={styles.choiceTitle}>{society.societyName}</Text>
                  <Text style={styles.copy}>
                    {society.trialAvailable
                      ? `Trial available · Travel fee ₹${society.travelFee ?? 0}`
                      : society.unavailableReason || 'Trial unavailable'}
                  </Text>
                </TouchableOpacity>
              ))}
            </Card>

            {selectedSociety?.trialAvailable ? (
              <>
                <Card style={styles.section}>
                  <Text style={styles.heading}>
                    {selectedSociety.trialWashService?.name || 'Trial wash'}
                  </Text>
                  <Text style={styles.copy}>
                    Free wash · ₹{selectedSociety.travelFee ?? 0} cash travel fee
                  </Text>
                  <Text style={styles.subheading}>Eligible vehicle</Text>
                  {selectedSociety.cars.map(car => (
                    <TouchableOpacity
                      key={car._id}
                      accessibilityRole="button"
                      disabled={!car.eligible}
                      onPress={() => {
                        setSelectedCarId(car._id);
                        setBookingTime('');
                      }}
                      style={[
                        styles.choice,
                        selectedCarId === car._id && styles.selected,
                        !car.eligible && styles.disabled,
                      ]}>
                      <Text style={styles.choiceTitle}>
                        {car.registrationNumber}
                        {car.make || car.model
                          ? ` · ${[car.make, car.model].filter(Boolean).join(' ')}`
                          : ''}
                      </Text>
                      {!car.eligible ? (
                        <Text style={styles.copy}>
                          {car.unavailableReason || 'Not eligible'}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  ))}
                </Card>

                {selectedCar?.eligible ? (
                  <Card style={styles.section}>
                    <Text style={styles.heading}>Choose schedule</Text>
                    <TextField
                      label={`Service date (YYYY-MM-DD; from ${getMinimumBookingDate()})`}
                      value={bookingDate}
                      onChangeText={value => {
                        setBookingDate(value);
                        setBookingTime('');
                      }}
                      placeholder="YYYY-MM-DD"
                    />
                    {bookingDate.length === 10 &&
                    !isValidBookingDateKey(bookingDate) ? (
                      <Text style={styles.error}>
                        Enter a real date in YYYY-MM-DD format.
                      </Text>
                    ) : bookingDate.length === 10 &&
                      bookingDate < getMinimumBookingDate() ? (
                      <Text style={styles.error}>
                        Choose a date on or after {getMinimumBookingDate()}.
                      </Text>
                    ) : isSelectableTrialDate(bookingDate) ? (
                      isLoadingSlots ? (
                        <Text style={styles.copy}>Checking available times…</Text>
                      ) : isSlotsError ? (
                        <Text style={styles.error}>
                          Available times could not be loaded. Please change the date and retry.
                        </Text>
                      ) : slots.length === 0 ? (
                        <Text style={styles.copy}>No available time slots for this date.</Text>
                      ) : (
                        <View style={styles.slotGrid}>
                          {slots.map(slot => (
                            <TouchableOpacity
                              key={`${slot._id}-${slot.startTime}`}
                              accessibilityRole="button"
                              onPress={() => setBookingTime(slot.startTime)}
                              style={[
                                styles.slot,
                                bookingTime === slot.startTime && styles.selected,
                              ]}>
                              <Text style={styles.choiceTitle}>{slot.startTime}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )
                    ) : null}
                  </Card>
                ) : null}
              </>
            ) : null}
          </>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <ActionButton
          title={isCreating ? 'Requesting trial…' : 'Request trial wash'}
          onPress={() => {
            submit();
          }}
          loading={isCreating}
          disabled={
            !selectedSociety?.trialAvailable ||
            !selectedCar?.eligible ||
            !isSelectableTrialDate(bookingDate) ||
            !bookingTime
          }
        />
      </ScrollView>
    </Page>
  );
};

const styles = StyleSheet.create({
  content: {gap: 14, paddingBottom: 24},
  section: {gap: 10, padding: 14},
  heading: {fontSize: 16, fontWeight: '800', color: colors.ink},
  subheading: {marginTop: 6, fontSize: 14, fontWeight: '700', color: colors.ink},
  copy: {fontSize: 14, lineHeight: 18, color: colors.muted},
  choice: {
    gap: 4,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  selected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  disabled: {opacity: 0.55},
  choiceTitle: {fontSize: 14, fontWeight: '700', color: colors.ink},
  slotGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  slot: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  error: {fontSize: 14, color: colors.danger},
});

export default CustomerTrialBookingScreen;
