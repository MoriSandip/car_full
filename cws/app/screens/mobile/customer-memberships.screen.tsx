import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,

  RefreshControl,
  Share,
  ScrollView,
  StyleSheet,


} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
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
  ErrorBottomSheet,
  FilterBottomSheet,
  IconActionButton,
  InfoMessage,
  ListItemTouchableOpacity,
  Page,
  SearchFilterBar,
  TextField,
} from '../../components/mobile/ui';
import { BottomSheet } from '../../components/bottomSheet/BottomSheet';
import {
  useGetMembershipOffersQuery,
  useGetMembershipPlansQuery,
  useGetMyCarsQuery,
  useGetMyMembershipsQuery,
  useLazyGetMyMembershipsQuery,
  useGetMyReferralQuery,
  usePurchaseMembershipMutation,
  useStartStripeMembershipCheckoutMutation,
} from '../../store/customer.api';
import {useGetMyCompanyFeaturesQuery} from '../../store/company.api';
import { Membership, MembershipPlan, RelatedEntity } from '../../store/types';
import { savePendingStripePayment } from '../../store/pending-payment';
import {useLoadingPress} from '../../components/mobile/use-loading-press';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';

const idOf = (value: RelatedEntity | undefined) =>
  typeof value === 'string' ? value : value?._id ?? '';
const labelOf = (value: RelatedEntity | undefined) =>
  typeof value === 'string'
    ? value
    : value?.registrationNumber ?? value?.name ?? 'Car';
const vehicleNameOf = (value: RelatedEntity | undefined) =>
  value && typeof value === 'object'
    ? [value.make, value.model].filter(Boolean).join(' ')
    : '';
const errorText = (error: unknown) => {
  const value = error as { data?: { message?: string }; message?: string };
  return (
    value.data?.message || value.message || 'Request could not be completed.'
  );
};
const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(date.getDate()).padStart(2, '0')}`;

const membershipStatusOptions = [
  { label: 'All memberships', value: 'All' },
  { label: 'Active', value: 'Active' },
  { label: 'Payment pending', value: 'Pending' },
  { label: 'Expired', value: 'Expired' },
  { label: 'Cancelled', value: 'Cancelled' },
];

const CustomerMembershipsScreen = () => {
  const {data: featureResponse} = useGetMyCompanyFeaturesQuery();
  const canLoadSocietyData = featureResponse?.data?.features?.societies === true;
  const [purchaseVisible, setPurchaseVisible] = useState(false);
  const [carId, setCarId] = useState('');
  const [planId, setPlanId] = useState('');
  const [offerId, setOfferId] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Stripe' | 'Cash'>('Stripe');
  const [startDate, setStartDate] = useState(() => localDate(new Date()));
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [error, setError] = useState('');
  const [purchaseNotice, setPurchaseNotice] = useState('');
  const [errorVisible, setErrorVisible] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({carId: '', planId: ''});
  const [status, setStatus] = useState('All');
  const [draftStatus, setDraftStatus] = useState(status);
  const [filterVisible, setFilterVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeMembershipRecords, setActiveMembershipRecords] = useState<
    Membership[]
  >([]);
  const [isLoadingActiveMembershipRecords, setIsLoadingActiveMembershipRecords] =
    useState(true);
  const [activeMembershipLoadError, setActiveMembershipLoadError] =
    useState('');
  const dateStyles = useDefaultStyles();
  const carsQuery = useGetMyCarsQuery(undefined, {
    skip: !canLoadSocietyData,
  });
  const plansQuery = useGetMembershipPlansQuery(
    {carId},
    {skip: !carId},
  );
  const offersQuery = useGetMembershipOffersQuery(planId, { skip: !planId });
  const membershipsQuery = useGetMyMembershipsQuery({ page, limit: 20 });
  const activeMembershipSummaryQuery = useGetMyMembershipsQuery({
    page: 1,
    limit: 100,
  });
  const [fetchMembershipPage] = useLazyGetMyMembershipsQuery();
  const referralQuery = useGetMyReferralQuery();
  const [purchase, purchaseState] = usePurchaseMembershipMutation();
  const [startCheckout, checkoutState] =
    useStartStripeMembershipCheckoutMutation();
  const cars = (carsQuery.data?.data ?? []).filter(
    car => car.status === 'Active' && car.verificationStatus === 'VERIFIED',
  );
  const plans = useMemo(
    () => plansQuery.currentData?.data ?? [],
    [plansQuery.currentData?.data],
  );
  const offers = offersQuery.data?.data ?? [];
  const selectedCar = cars.find(car => car._id === carId);
  const availablePlans = useMemo(
    () =>
      plans.filter(
        plan => idOf(plan.societyId) === idOf(selectedCar?.societyId),
      ),
    [plans, selectedCar],
  );
  useEffect(() => {
    const next = membershipsQuery.data?.data ?? [];
    setMemberships(previous =>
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
  }, [membershipsQuery.data?.data, page]);
  useEffect(() => {
    let isCurrent = true;
    const firstPage = activeMembershipSummaryQuery.data;
    if (!firstPage) return;
    setIsLoadingActiveMembershipRecords(true);

    const loadAllMembershipPages = async () => {
      try {
        const allMemberships = [...firstPage.data];
        const totalPages = Math.max(1, firstPage.meta?.totalPage ?? 1);
        for (let summaryPage = 2; summaryPage <= totalPages; summaryPage += 1) {
          const response = await fetchMembershipPage({
            page: summaryPage,
            limit: 100,
          }).unwrap();
          allMemberships.push(...response.data);
        }
        if (isCurrent) {
          setActiveMembershipRecords(allMemberships);
          setActiveMembershipLoadError('');
        }
      } catch {
        if (isCurrent) {
          setActiveMembershipRecords([]);
          setActiveMembershipLoadError(
            'Additional active membership records could not be loaded.',
          );
        }
      } finally {
        if (isCurrent) setIsLoadingActiveMembershipRecords(false);
      }
    };

    void loadAllMembershipPages();
    return () => {
      isCurrent = false;
    };
  }, [activeMembershipSummaryQuery.data, fetchMembershipPage]);
  const visibleMemberships = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = memberships.filter(membership => {
      if (status !== 'All' && membership.status !== status) return false;
      if (!term) return true;
      return [
        membership.planNameSnapshot,
        labelOf(membership.planId),
        labelOf(membership.carId),
        membership.status,
        membership.paymentStatus,
        membership.totalAmount,
        membership.startDate,
        membership.endDate,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
    return [...filtered].sort((a, b) => {
      const aValue = new Date(a.createdAt ?? a.startDate).getTime();
      const bValue = new Date(b.createdAt ?? b.startDate).getTime();
      return sortOrder === 'desc' ? bValue - aValue : aValue - bValue;
    });
  }, [memberships, search, status, sortOrder]);
  const activeStatusLabel =
    membershipStatusOptions.find(option => option.value === status)?.label ??
    status;

  const pay = async (membership: Membership) => {
    if (
      membership.paymentMethod === 'Cash' &&
      membership.status === 'Pending' &&
      membership.paymentStatus !== 'Paid'
    ) {
      setError(
        'This membership is waiting for Admin to confirm the offline cash payment.',
      );
      setErrorVisible(true);
      return false;
    }
    try {
      const checkout = await startCheckout({
        membershipId: membership._id,
      }).unwrap();
      if (checkout.data.alreadyPaid) {
        await membershipsQuery.refetch();
        return true;
      }
      if (!checkout.data.url) {
        throw new Error('Checkout URL is unavailable.');
      }
      await savePendingStripePayment({
        sessionId: checkout.data.sessionId,
        kind: 'membership',
      });
      await Linking.openURL(checkout.data.url);
      return true;
    } catch (requestError) {
      setError(errorText(requestError));
      setErrorVisible(true);
      return false;
    }
  };

  const buy = async () => {
    setError('');
    setPurchaseNotice('');
    const errors = {
      carId: carId ? '' : 'Choose a verified car.',
      planId: planId ? '' : 'Choose a membership plan.',
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      setErrorVisible(true);
      return;
    }
    if (!carId || !planId) {
      return;
    }
    try {
      const membership = await purchase({
        carId,
        planId,
        paymentMethod,
        ...(offerId ? { offerId } : {}),
        ...(couponCode ? { couponCode: couponCode.trim().toUpperCase() } : {}),
        ...(referralCode ? { referralCode: referralCode.trim().toUpperCase() } : {}),
        startDate,
      }).unwrap();
      if (membership.data.paymentStatus === 'Paid') {
        membershipsQuery.refetch();
        setPurchaseVisible(false);
      } else if (paymentMethod === 'Cash') {
        membershipsQuery.refetch();
        setPurchaseNotice(
          'Cash payment request submitted. The membership stays pending until Admin records the payment. Monthly plans are scheduled automatically after confirmation.',
        );
        setPurchaseVisible(false);
      } else {
        const checkoutOpened = await pay(membership.data);
        if (checkoutOpened) setPurchaseVisible(false);
      }
      membershipsQuery.refetch();
    } catch (requestError) {
      setError(errorText(requestError));
      setErrorVisible(true);
    }
  };

  const shareReferralCode = async () => {
    const code = referralQuery.data?.data?.code;
    if (!code) {
      setError('Your referral code is not available yet.');
      return;
    }
    try {
      await Share.share({
        title: 'CarWash referral',
        message: `Use my CarWash referral code ${code} when you purchase a membership.`,
      });
    } catch {
      setError('Referral code could not be shared.');
    }
  };
  const shareReferralAction = useLoadingPress(shareReferralCode);
  const todayKey = localDate(new Date());
  const activeMemberships =
    activeMembershipRecords.filter(
      membership =>
        membership.status === 'Active' &&
        membership.paymentStatus === 'Paid' &&
        membership.startDate.slice(0, 10) <= todayKey &&
        membership.endDate.slice(0, 10) >= todayKey,
    ) ?? [];
  const activeCarCount = new Set(
    activeMemberships.map(membership => idOf(membership.carId)).filter(Boolean),
  ).size;

  return (
    <Page
      listData={
        membershipsQuery.isLoading || membershipsQuery.isError
          ? []
          : visibleMemberships
      }
      isLoading={membershipsQuery.isLoading}
      isFetching={membershipsQuery.isFetching}
      onEndReached={() => {
        const totalPages = membershipsQuery.data?.meta?.totalPage ?? 1;
        if (
          !membershipsQuery.isFetching &&
          page < totalPages
        ) {
          setPage(current => current + 1);
        }
      }}
      isError={membershipsQuery.isError}
      errorMessage="Memberships could not be loaded. Please retry."
      emptyTitle={
        memberships.length === 0
          ? 'No memberships yet'
          : 'No matching memberships'
      }
      emptyMessage={
        memberships.length === 0
          ? 'Choose a verified car and plan to create a membership.'
          : 'Try another search or reset the status filter.'
      }
      emptyAction={
        memberships.length > 0 ? (
          <ActionButton
            title="Clear filters"
            onPress={() => {
              setStatus('All');
              setDraftStatus('All');
              setSearch('');
            }}
          />
        ) : undefined
      }
      listKeyExtractor={membership => membership._id}
      renderListItem={({ item: membership, index }) => (
        <MembershipHistoryCard
          membership={membership}
          entranceIndex={index}
          onPay={() => pay(membership)}
          paymentError={error}
        />
      )}
      refreshControl={
        <RefreshControl
          refreshing={membershipsQuery.isFetching}
          onRefresh={() => {
            membershipsQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
      headerAction={
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Purchase membership"
          onPress={() => {
            setError('');
            setPurchaseNotice('');
            setStartDate(localDate(new Date()));
            setFieldErrors({carId: '', planId: ''});
            setPurchaseVisible(true);
          }}
          style={styles.addButton}
        >
          <Feather name="plus" size={21} color={colors.white} />
        </TouchableOpacity>
      }
    >
      <Card style={styles.purchaseCard}>
        <Text style={styles.sectionTitle}>Active memberships</Text>
        {activeMembershipSummaryQuery.isError || activeMembershipLoadError ? (
          <InfoMessage
            text={
              activeMembershipLoadError ||
              'Active memberships could not be loaded.'
            }
            variant="error"
          />
        ) : activeMembershipSummaryQuery.isLoading ||
          isLoadingActiveMembershipRecords ? (
          <Text style={styles.body}>Loading active memberships...</Text>
        ) : (
          <Text style={styles.body}>
            {activeMemberships.length} active plan
            {activeMemberships.length === 1 ? '' : 's'} across {activeCarCount}{' '}
            {activeCarCount === 1 ? 'car' : 'cars'}
          </Text>
        )}
      </Card>
      <Card style={styles.purchaseCard}>
        <Text style={styles.sectionTitle}>Offers & Referral Rewards</Text>
        <Text style={styles.body}>
          Your code: {referralQuery.data?.data?.code ?? 'Loading...'}
        </Text>
        <Text style={styles.body}>
          Referrals: {referralQuery.data?.data?.totalReferrals ?? 0} · Wallet credit earned: ₹
          {referralQuery.data?.data?.earnedAmount ?? 0}
        </Text>
        {referralQuery.isError ? (
          <InfoMessage
            text="Referral details could not be loaded."
            variant="error"
          />
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{
            disabled:
              shareReferralAction.isDisabled ||
              !referralQuery.data?.data?.code,
            busy: shareReferralAction.isLoading,
          }}
          disabled={
            shareReferralAction.isDisabled ||
            !referralQuery.data?.data?.code
          }
          onPress={shareReferralAction.onPress}
          style={styles.referralShareButton}>
          {shareReferralAction.isLoading ? (
            <MotionAwareActivityIndicator color={colors.white} />
          ) : (
            <>
              <Feather name="share-2" size={15} color={colors.white} />
              <Text style={styles.referralShareText}>Share referral code</Text>
            </>
          )}
        </TouchableOpacity>
      </Card>
      {!purchaseVisible && error ? (
        <InfoMessage text={error} variant="error" />
      ) : null}
      {!purchaseVisible && purchaseNotice ? (
        <InfoMessage text={purchaseNotice} variant="success" />
      ) : null}
      <BottomSheet
        visible={purchaseVisible}
        setVisible={setPurchaseVisible}
        onClose={() => {
          setCarId('');
          setPlanId('');
          setOfferId('');
          setCouponCode('');
          setReferralCode('');
          setStartDate('');
          setDatePickerVisible(false);
          setFieldErrors({carId: '', planId: ''});
          setError('');
        }}>
        <View style={styles.formSheet}>
          <View style={styles.sheetHandleContainer}>
            <View style={styles.sheetHandle} />
          </View>
          <View style={styles.formSheetHeader}>
            <Text style={styles.formSheetTitle}>Purchase a membership</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close form"
              onPress={() => setPurchaseVisible(false)}
              style={styles.closeButton}
            >
              <Feather name="x" size={19} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={styles.formSheetScroll}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            nestedScrollEnabled
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={styles.formSheetContent}
          >
            {error ? <InfoMessage text={error} variant="error" /> : null}
            <Card style={styles.purchaseCard}>
              <View style={styles.purchaseHeading}>
                <View style={styles.purchaseIcon}>
                  <Feather
                    name="shopping-bag"
                    size={17}
                    color={colors.primary}
                  />
                </View>
                <Text style={styles.sectionTitle}>Purchase a membership</Text>
              </View>
              <Text style={styles.label}>Verified car</Text>
              <View style={styles.choices}>
                {cars.map(car => (
                  <TouchableOpacity
                    key={car._id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: carId === car._id }}
                    onPress={() => {
                      setCarId(car._id);
                      setPlanId('');
                      setOfferId('');
                      setFieldErrors(old => ({...old, carId: '', planId: ''}));
                    }}
                    style={[
                      styles.carOption,
                      carId === car._id && styles.carOptionSelected,
                    ]}
                  >
                    <View style={styles.carOptionIcon}>
                      <Feather
                        name="truck"
                        size={16}
                        color={
                          carId === car._id ? colors.primary : colors.muted
                        }
                      />
                    </View>
                    <View style={styles.carOptionCopy}>
                      <Text style={styles.carOptionTitle} numberOfLines={1}>
                        {labelOf(car)}
                      </Text>
                      <Text style={styles.carOptionHint} numberOfLines={1}>
                        Verified vehicle
                      </Text>
                    </View>
                    <Feather
                      name={carId === car._id ? 'check-circle' : 'circle'}
                      size={19}
                      color={carId === car._id ? colors.primary : '#AAB8C2'}
                    />
                  </TouchableOpacity>
                ))}
                {!cars.length ? (
                  <Text style={styles.body}>
                    Add a car and wait for admin verification before buying a
                    plan.
                  </Text>
                ) : null}
                <FormFieldError message={fieldErrors.carId} />
              </View>
              <Text style={styles.label}>Plan</Text>
              <View style={styles.choices}>
                {availablePlans.map((plan: MembershipPlan) => (
                  <PlanOption
                    key={plan._id}
                    plan={plan}
                    selected={planId === plan._id}
                    onPress={() => {
                      setPlanId(plan._id);
                      setOfferId('');
                      setFieldErrors(old => ({...old, planId: ''}));
                    }}
                  />
                ))}
                {carId && plansQuery.isError ? (
                  <TouchableOpacity onPress={() => plansQuery.refetch()}>
                    <Text style={styles.body}>
                      Could not load plans for this society. Tap to retry.
                    </Text>
                  </TouchableOpacity>
                ) : carId && plansQuery.isFetching ? (
                  <Text style={styles.body}>
                    Loading plans for this society...
                  </Text>
                ) : carId && !availablePlans.length ? (
                  <Text style={styles.body}>
                    No active plans are available for this car&apos;s society.
                  </Text>
                ) : null}
                <FormFieldError message={fieldErrors.planId} />
              </View>
              {offers.length ? (
                <>
                  <Text style={styles.label}>Eligible offer (optional)</Text>
                  <View style={styles.choices}>
                    {offers.map(offer => (
                      <TouchableOpacity
                        key={offer._id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: offerId === offer._id }}
                        onPress={() =>
                          setOfferId(offerId === offer._id ? '' : offer._id)
                        }
                        style={[
                          styles.offerOption,
                          offerId === offer._id && styles.offerOptionSelected,
                        ]}
                      >
                        <Feather
                          name="tag"
                          size={14}
                          color={
                            offerId === offer._id
                              ? colors.primary
                              : colors.muted
                          }
                        />
                        <Text
                          style={[
                            styles.offerText,
                            offerId === offer._id && styles.offerTextSelected,
                          ]}
                          numberOfLines={2}
                        >
                          {offer.title} · {offer.discountValue}
                          {offer.discountType === 'Percentage' ? '%' : ' off'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : null}
              <Text style={styles.label}>Coupon code (optional)</Text>
              <TextField
                label={null}
                value={couponCode}
                onChangeText={value =>
                  setCouponCode(value.toUpperCase().replace(/\s/g, ''))
                }
                placeholder="Enter coupon"
                autoCapitalize="characters"
                maxLength={30}
              />
              <Text style={styles.label}>Referral code (optional)</Text>
              <TextField
                label={null}
                value={referralCode}
                onChangeText={value =>
                  setReferralCode(value.toUpperCase().replace(/\s/g, ''))
                }
                placeholder="Enter friend's referral code"
                autoCapitalize="characters"
                maxLength={30}
              />
              <Text style={styles.label}>Membership start date</Text>
              <TouchableOpacity
                onPress={() => setDatePickerVisible(true)}
                accessibilityRole="button"
              >
                <TextField
                  label={null}
                  value={startDate}
                  editable={false}
                  pointerEvents="none"
                  placeholder="Choose a start date"
                />
              </TouchableOpacity>
              <Text style={styles.body}>
                This is the first day of your service schedule. Monthly plan
                washes are scheduled for each validity day after payment is
                confirmed. Worker assignment is handled separately.
              </Text>
              <Text style={styles.label}>Payment method</Text>
              <View style={styles.choices}>
                {(['Stripe', 'Cash'] as const).map(method => (
                  <TouchableOpacity
                    key={method}
                    accessibilityRole="button"
                    accessibilityState={{selected: paymentMethod === method}}
                    onPress={() => setPaymentMethod(method)}
                    style={[
                      styles.offerOption,
                      paymentMethod === method && styles.offerOptionSelected,
                    ]}
                  >
                    <Feather
                      name={method === 'Cash' ? 'dollar-sign' : 'credit-card'}
                      size={14}
                      color={paymentMethod === method ? colors.primary : colors.muted}
                    />
                    <Text
                      style={[
                        styles.offerText,
                        paymentMethod === method && styles.offerTextSelected,
                      ]}
                    >
                      {method === 'Cash'
                        ? 'Offline cash (Admin confirms)'
                        : 'Online payment'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <ActionButton
                title={
                  purchaseState.isLoading
                    ? 'Submitting membership...'
                    : checkoutState.isLoading
                    ? 'Opening secure checkout...'
                    : paymentMethod === 'Cash'
                    ? 'Request cash payment'
                    : 'Continue to payment'
                }
                onPress={buy}
                disabled={
                  !carId ||
                  !planId ||
                  purchaseState.isLoading ||
                  checkoutState.isLoading
                }
              />
            </Card>
          </ScrollView>
        </View>
      </BottomSheet>
      <BottomSheet
        visible={datePickerVisible}
        setVisible={setDatePickerVisible}
      >
        <View style={styles.datePicker}>
          <DateTimePicker
            mode="single"
            date={startDate || new Date()}
            minDate={new Date()}
            styles={dateStyles}
            onChange={({ date }: { date?: DateType }) => {
              if (date) setStartDate(localDate(new Date(String(date))));
            }}
          />
          <ActionButton
            title="Done"
            onPress={() => setDatePickerVisible(false)}
          />
        </View>
      </BottomSheet>
      <ErrorBottomSheet
        visible={errorVisible}
        errors={[
          ...Object.values(fieldErrors).filter(Boolean),
          ...(error ? [error] : []),
        ]}
        onClose={() => setErrorVisible(false)}
      />
      <View style={styles.historyHeading}>
        <View style={styles.historyTitleGroup}>
          <Text style={styles.sectionTitle}>Membership history</Text>
          <Text style={styles.historySubtitle}>
            {visibleMemberships.length} of {memberships.length} memberships
          </Text>
        </View>
      </View>
      <SearchFilterBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search memberships"
        onSortPress={() => setSortOrder(current => current === 'desc' ? 'asc' : 'desc')}
        sortAccessibilityLabel={`Sort memberships, currently ${sortOrder === 'desc' ? 'newest first' : 'oldest first'}`}
        filterAccessibilityLabel={`Filter memberships, currently ${activeStatusLabel}`}
        hasActiveFilters={status !== 'All'}
        onFilterPress={() => {
          setDraftStatus(status);
          setFilterVisible(true);
        }}
      />
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilterText}>{activeStatusLabel}</Text>
        </View>
      </View>
      <FilterBottomSheet
        visible={filterVisible}
        setVisible={setFilterVisible}
        title="Filter memberships"
        subtitle="Choose which membership statuses to show"
        groups={[
          {
            key: 'membershipStatus',
            title: 'Membership status',
            value: draftStatus,
            defaultValue: 'All',
            options: membershipStatusOptions,
            onChange: setDraftStatus,
          },
        ]}
        onApply={() => setStatus(draftStatus)}
        onReset={() => setStatus('All')}
      />
      {null}
    </Page>
  );
};

const PlanOption = ({
  plan,
  selected,
  onPress,
}: {
  plan: MembershipPlan;
  selected: boolean;
  onPress: () => void;
}) => (
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityState={{ selected }}
    onPress={onPress}
    style={[styles.planOption, selected && styles.selectedPlan]}
  >
    <View style={styles.planCopy}>
      <Text style={styles.cardTitle}>{plan.name}</Text>
      <Text style={styles.body} numberOfLines={2}>
        {plan.includedWashes} washes · {plan.validityDays} days
        {plan.description ? ` · ${plan.description}` : ''}
      </Text>
      {plan.billingCycle === 'Monthly' && plan.dailyWashServiceId ? (
        <Text style={styles.body} numberOfLines={1}>
          Daily wash: {labelOf(plan.dailyWashServiceId)}
        </Text>
      ) : null}
    </View>
    <Text style={styles.planPrice}>₹{plan.price}</Text>
    <Feather
      name={selected ? 'check-circle' : 'circle'}
      size={19}
      color={selected ? colors.primary : '#AAB8C2'}
    />
  </TouchableOpacity>
);

const MembershipHistoryCard = ({
  membership,
  onPay,
  paymentError,
  entranceIndex,
}: {
  membership: Membership;
  onPay: () => Promise<boolean>;
  paymentError: string;
  entranceIndex: number;
}) => {
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [selectedWash, setSelectedWash] = useState<
    NonNullable<Membership['washHistory']>[number] | null
  >(null);
  const remainingWashes =
    membership.remainingWashes ??
    Math.max(
      0,
      membership.includedWashes -
        membership.usedWashes -
        membership.reservedWashes,
    );
  const completedWashes = membership.completedWashes ?? membership.usedWashes;
  const isMonthlyPlan =
    typeof membership.planId === 'object' &&
    membership.planId.billingCycle === 'Monthly';
  const washProgress =
    membership.includedWashes > 0
      ? Math.min(
          100,
          ((completedWashes + membership.reservedWashes) /
            membership.includedWashes) *
            100,
        )
      : 0;
  const statusStyle =
    membership.status === 'Active'
      ? styles.statusActive
      : membership.status === 'Pending'
      ? styles.statusPending
      : membership.status === 'Expired'
      ? styles.statusExpired
      : styles.statusCancelled;
  const statusTextStyle =
    membership.status === 'Active'
      ? styles.statusActiveText
      : membership.status === 'Pending'
      ? styles.statusPendingText
      : membership.status === 'Expired'
      ? styles.statusExpiredText
      : styles.statusCancelledText;

  const pay = async () => {
    if (await onPay()) setDetailsVisible(false);
  };

  return (
    <>
      <ListItemTouchableOpacity
        accessibilityLabel={`View ${
          membership.planNameSnapshot || 'membership'
        } details`}
        entranceIndex={entranceIndex}
        onPress={() => setDetailsVisible(true)}
      >
        <Card style={styles.membershipCard}>
          <View style={styles.membershipCardHeader}>
            <View style={styles.historyIcon}>
              <Feather name="award" size={16} color={colors.primary} />
            </View>
            <View style={styles.historyCopy}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {membership.planNameSnapshot || labelOf(membership.planId)}
              </Text>
              <Text style={styles.body} numberOfLines={1}>
                {[vehicleNameOf(membership.carId), labelOf(membership.carId)]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <View style={[styles.membershipStatus, statusStyle]}>
              <Text style={[styles.membershipStatusText, statusTextStyle]}>
                {membership.status}
              </Text>
            </View>
          </View>
          <View style={styles.washSummary}>
            <View style={styles.washSummaryCopy}>
              <Text style={styles.washSummaryCount}>{remainingWashes}</Text>
              <Text style={styles.washSummaryLabel}>washes available</Text>
            </View>
            <Text style={styles.washSummaryTotal}>
              {completedWashes + membership.reservedWashes}/
              {membership.includedWashes} used
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[styles.progressFill, { width: `${washProgress}%` }]}
            />
          </View>
          <View style={styles.membershipCardFooter}>
            <View style={styles.membershipPayment}>
              <Text style={styles.membershipAmount}>
                ₹{membership.totalAmount}
              </Text>
              <Text style={styles.paymentStatusText}>
                {membership.paymentStatus}
              </Text>
            </View>
            <View style={styles.membershipValidity}>
              <Feather name="calendar" size={13} color={colors.muted} />
              <Text style={styles.membershipValidity} numberOfLines={1}>
                Valid until {new Date(membership.endDate).toLocaleDateString()}
              </Text>
              <Feather name="chevron-right" size={16} color={colors.primary} />
            </View>
          </View>
        </Card>
      </ListItemTouchableOpacity>
      <BottomSheet visible={detailsVisible} setVisible={setDetailsVisible}>
        <View style={styles.formSheet}>
          <View style={styles.sheetHandleContainer}>
            <View style={styles.sheetHandle} />
          </View>
          <View style={styles.formSheetHeader}>
            <Text style={styles.formSheetTitle}>Membership details</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close membership details"
              onPress={() => setDetailsVisible(false)}
              style={styles.closeButton}
            >
              <Feather name="x" size={19} color={colors.ink} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={styles.detailsScroll}
            contentContainerStyle={styles.detailsContent}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            automaticallyAdjustKeyboardInsets
          >
            <Card style={styles.membershipDetailHero}>
              <View style={styles.membershipCardHeader}>
                <View style={styles.detailHeroIcon}>
                  <Feather name="award" size={20} color={colors.primary} />
                </View>
                <View style={styles.historyCopy}>
                  <Text style={styles.cardTitle}>
                    {membership.planNameSnapshot || labelOf(membership.planId)}
                  </Text>
                  <Text style={styles.body}>{labelOf(membership.carId)}</Text>
                </View>
                <View style={[styles.membershipStatus, statusStyle]}>
                  <Text style={[styles.membershipStatusText, statusTextStyle]}>
                    {membership.status}
                  </Text>
                </View>
              </View>
              <View style={styles.detailAmountRow}>
                <Text style={styles.membershipAmount}>
                  ₹{membership.totalAmount}
                </Text>
                <Text style={styles.paymentStatusText}>
                  {membership.paymentStatus}
                </Text>
              </View>
              <View style={styles.detailDateRow}>
                <Feather name="calendar" size={14} color={colors.primary} />
                <Text style={styles.detailDateText}>
                  {new Date(membership.startDate).toLocaleDateString()} –{' '}
                  {new Date(membership.endDate).toLocaleDateString()}
                </Text>
              </View>
              <View style={styles.detailUsage}>
                <View style={styles.detailUsageHeader}>
                  <Text style={styles.detailUsageTitle}>Wash balance</Text>
                  <Text style={styles.detailUsageCount}>
                    {remainingWashes} left
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[styles.progressFill, { width: `${washProgress}%` }]}
                  />
                </View>
                <Text style={styles.detailUsageCaption}>
                  {completedWashes} completed · {membership.reservedWashes}{' '}
                  scheduled of {membership.includedWashes}
                </Text>
              </View>
            </Card>
            <Card style={styles.detailSection}>
              <View style={styles.detailSectionHeading}>
                <View style={styles.sectionIcon}>
                  <Feather
                    name="credit-card"
                    size={15}
                    color={colors.primary}
                  />
                </View>
                <Text style={styles.cardTitle}>Membership & payment</Text>
              </View>
              <MembershipDetail
                title="Payment status"
                value={membership.paymentStatus}
              />
              {membership.paymentMethod ? (
                <MembershipDetail
                  title="Payment method"
                  value={membership.paymentMethod}
                />
              ) : null}
              <MembershipDetail
                title="Validity"
                value={
                  membership.status === 'Active'
                    ? `${membership.daysRemaining ?? 0} days remaining`
                    : membership.status === 'Expired'
                    ? 'Membership expired'
                    : membership.status === 'Cancelled'
                    ? 'Membership cancelled'
                    : `Plan validity: ${membership.planValidityDays ?? 0} days`
                }
              />
              <MembershipDetail
                title={
                  membership.renewalDueSoon ? 'Renew soon' : 'Renewal date'
                }
                value={new Date(
                  membership.renewalDueDate || membership.endDate,
                ).toLocaleDateString()}
              />
              <MembershipDetail
                title="Included services"
                value={
                  membership.planServicesSnapshot?.join(', ') || 'Plan services'
                }
              />
              {paymentError ? (
                <InfoMessage text={paymentError} variant="error" />
              ) : null}
              {membership.paymentMethod === 'Cash' &&
              membership.status === 'Pending' &&
              membership.paymentStatus !== 'Paid' ? (
                <InfoMessage
                  text="Offline cash payment is awaiting Admin confirmation. The membership activates after payment is recorded; Monthly plans are then scheduled automatically."
                />
              ) : null}
              {membership.status === 'Pending' &&
              membership.paymentStatus !== 'Paid' &&
              membership.paymentMethod !== 'Cash' ? (
                <View style={styles.membershipDetailActions}>
                  <IconActionButton
                    accessibilityLabel="Pay for membership"
                    icon="credit-card"
                    onPress={pay}
                  />
                </View>
              ) : null}
            </Card>
            <View style={styles.historySectionHeading}>
              <View>
                <Text style={styles.sectionTitle}>
                  {isMonthlyPlan
                    ? 'Auto-scheduled wash dates'
                    : 'Daily wash history'}
                </Text>
                <Text style={styles.historySubtitle}>
                  {isMonthlyPlan
                    ? `${membership.washHistory?.length ?? 0} selected wash dates · one for each validity day`
                    : `${membership.washHistory?.length ?? 0} washes on this plan`}
                </Text>
              </View>
            </View>
            {membership.washHistory?.length ? (
              membership.washHistory.map((wash, index) => (
                <ListItemTouchableOpacity
                  key={wash._id}
                  entranceIndex={index}
                  accessibilityLabel={`View ${wash.serviceNameSnapshot} wash details`}
                  onPress={() => setSelectedWash(wash)}
                >
                  <Card style={styles.historyRow}>
                    <View style={styles.washHistoryHeader}>
                      <View style={styles.washHistoryIcon}>
                        <Feather
                          name={isMonthlyPlan ? 'check-circle' : 'droplet'}
                          size={15}
                          color={colors.primary}
                        />
                      </View>
                      <View style={styles.washHistoryCopy}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {wash.serviceNameSnapshot}
                        </Text>
                        <Text style={styles.body}>
                          {new Date(wash.bookingDate).toLocaleDateString()} ·{' '}
                          {wash.bookingTime}
                        </Text>
                      </View>
                      <View style={styles.washStatusPill}>
                        <Text style={styles.washStatusText}>
                          {wash.workStatus || wash.status}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.washItemFooter}>
                      <Text style={styles.washItemFooter}>
                        View wash details
                      </Text>
                      <Feather
                        name="chevron-right"
                        size={16}
                        color={colors.primary}
                      />
                    </View>
                  </Card>
                </ListItemTouchableOpacity>
              ))
            ) : (
              <Card style={styles.noWashHistory}>
                <View style={styles.emptyIcon}>
                  <Feather name="calendar" size={18} color={colors.primary} />
                </View>
                <Text style={styles.cardTitle}>No washes scheduled yet</Text>
                <Text style={styles.body}>
                  {isMonthlyPlan
                    ? 'Monthly wash dates are selected and scheduled automatically after payment is confirmed. If the membership is active and no dates appear, refresh or contact Support.'
                    : 'Scheduled washes for this membership will appear here.'}
                </Text>
              </Card>
            )}
          </ScrollView>
        </View>
      </BottomSheet>
      <DetailsSheet
        visible={Boolean(selectedWash)}
        setVisible={visible => !visible && setSelectedWash(null)}
        title="Wash details"
      >
        {selectedWash ? (
          <>
            <Card style={styles.washDetailHero}>
              <View style={styles.detailHeroIcon}>
                <Feather name="droplet" size={20} color={colors.primary} />
              </View>
              <Text style={styles.cardTitle}>
                {selectedWash.serviceNameSnapshot}
              </Text>
              <Text style={styles.body}>
                {new Date(selectedWash.bookingDate).toLocaleDateString()} ·{' '}
                {selectedWash.bookingTime}
              </Text>
              <View style={styles.washStatusPill}>
                <Text style={styles.washStatusText}>
                  {selectedWash.workStatus || selectedWash.status}
                </Text>
              </View>
            </Card>
            <Card style={styles.detailSection}>
              <View style={styles.detailSectionHeading}>
                <View style={styles.sectionIcon}>
                  <Feather name="activity" size={15} color={colors.primary} />
                </View>
                <Text style={styles.cardTitle}>Wash progress</Text>
              </View>
              <MembershipDetail
                title="Booking status"
                value={selectedWash.status}
              />
              <MembershipDetail
                title="Work status"
                value={selectedWash.workStatus || 'Not started'}
              />
              <MembershipDetail
                title="Completed"
                value={
                  selectedWash.workCompletedAt
                    ? new Date(selectedWash.workCompletedAt).toLocaleString()
                    : 'Not completed'
                }
              />
              <MembershipDetail
                title="Total work time"
                value={`${Math.floor(
                  (selectedWash.totalWorkingSeconds || 0) / 60,
                )} min`}
              />
            </Card>
          </>
        ) : null}
      </DetailsSheet>
    </>
  );
};

const MembershipDetail = ({
  title,
  value,
}: {
  title: string;
  value?: string;
}) => (
  <View style={styles.washDetail}>
    <Text style={styles.washDetailLabel}>{title}</Text>
    <Text style={styles.washDetailValue}>{value || '—'}</Text>
  </View>
);

const styles = StyleSheet.create({
  addButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  formSheet: {
    maxHeight: '98%',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: colors.surface,
    paddingTop: 8,
  },
  sheetHandleContainer: {alignItems: 'center', paddingTop: 2},
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  formSheetHeader: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  formSheetTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  formSheetContent: { gap: 12, padding: 16, paddingBottom: 28 },
  formSheetScroll: { flexShrink: 1 },
  detailsScroll: { flexShrink: 1 },
  detailsContent: { gap: 12, padding: 16, paddingBottom: 28 },
  purchaseCard: {borderRadius: 8, padding: 16},
  referralShareButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  referralShareText: { fontSize: 12, fontWeight: '700', color: colors.white },
  purchaseHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  purchaseIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  choices: { gap: 10 },
  carOption: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  carOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: '#EFF9F8',
  },
  carOptionIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  carOptionCopy: { flex: 1, gap: 4 },
  carOptionTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  carOptionHint: { fontSize: 12, color: colors.muted },
  offerOption: {
    maxWidth: '100%',
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  offerOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.paleBlue,
  },
  offerText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  offerTextSelected: { color: colors.primaryDark },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  body: { fontSize: 14, lineHeight: 20, color: colors.muted },
  membershipCard: { gap: 12, borderRadius: 8, padding: 12 },
  membershipCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  membershipDetailActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  washSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  washSummaryCopy: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  washSummaryCount: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.primaryDark,
  },
  washSummaryLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  washSummaryTotal: { fontSize: 12, fontWeight: '700', color: colors.muted },
  progressTrack: {
    height: 6,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  membershipCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  membershipPayment: { gap: 2 },
  paymentStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'capitalize',
  },
  membershipValidity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  membershipValidityText: { flexShrink: 1, fontSize: 12, color: colors.muted },
  historyHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  historyTitleGroup: { flex: 1, gap: 2 },
  historySubtitle: { fontSize: 12, color: colors.muted },
  activeFilters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activeFilterLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  activeFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  historyIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  historyCopy: { flex: 1, gap: 4 },
  membershipStatus: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  membershipStatusText: { fontSize: 10, fontWeight: '800' },
  statusActive: { backgroundColor: colors.successSoft },
  statusPending: { backgroundColor: colors.warningSoft },
  statusExpired: { backgroundColor: colors.canvas },
  statusCancelled: { backgroundColor: colors.dangerSoft },
  statusActiveText: { color: colors.success },
  statusPendingText: { color: colors.warning },
  statusExpiredText: { color: colors.muted },
  statusCancelledText: { color: colors.danger },
  membershipAmount: { fontSize: 18, fontWeight: '900', color: colors.ink },
  membershipEmpty: { alignItems: 'flex-start', gap: 10, borderRadius: 8 },
  emptyIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  historyRow: { gap: 12, borderRadius: 8 , padding: 12 },
  historySectionHeading: { marginTop: 4 },
  membershipDetailHero: { gap: 16, borderRadius: 8, padding: 16 },
  detailHeroIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  detailAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailDateText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  detailUsage: {
    gap: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  detailUsageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailUsageTitle: { fontSize: 12, fontWeight: '700', color: colors.ink },
  detailUsageCount: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  detailUsageCaption: { fontSize: 12, color: colors.muted },
  detailSection: { gap: 8, borderRadius: 8, padding: 12 },
  detailSectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 2,
  },
  sectionIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  washHistoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  washHistoryIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  washHistoryCopy: { flex: 1, gap: 2 },
  washStatusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  washStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
    textTransform: 'capitalize',
  },
  noWashHistory: { alignItems: 'flex-start', gap: 8, borderRadius: 8 , padding: 12 },
  washDetailHero: { alignItems: 'flex-start', gap: 8, borderRadius: 8 , padding: 12 },
  washItemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 6,
  },
  washItemFooterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  washDetail: {
    gap: 4,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  washDetailLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  washDetailValue: { fontSize: 14, lineHeight: 20, color: colors.ink },
  planOption: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  selectedPlan: { borderColor: colors.primary, backgroundColor: '#EFF9F8' },
  planCopy: { flex: 1, gap: 4 },
  planPrice: { fontSize: 14, fontWeight: '800', color: colors.ink },
  datePicker: {
    backgroundColor: colors.white,
    padding: 18,
    borderRadius: 8,
    gap: 12,
  },
});

export default CustomerMembershipsScreen;
