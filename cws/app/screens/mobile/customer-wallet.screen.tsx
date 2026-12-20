import React, {useCallback, useMemo, useRef, useState} from 'react';
import {
  Linking,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  FilterBottomSheet,
  InfoMessage,
  ListItemEntrance,
  Page,
  PageTitle,
  SearchFilterBar,
  SegmentedTabs,
  TextField,
} from '../../components/mobile/ui';
import {BottomSheet} from '../../components/bottomSheet/BottomSheet';
import {
  useCreateWalletRechargeCheckoutMutation,
  useGetMyWalletQuery,
  useRedeemWalletLoyaltyPointsMutation,
} from '../../store/customer.api';
import type {CustomerWalletTransaction} from '../../store/customer.api';
import {savePendingStripePayment} from '../../store/pending-payment';

type WalletActivityFilter = 'All' | 'Credit' | 'Debit';

const walletFilterOptions: {label: string; value: WalletActivityFilter}[] = [
  {label: 'All activity', value: 'All'},
  {label: 'Money added', value: 'Credit'},
  {label: 'Money spent', value: 'Debit'},
];

const EMPTY_TRANSACTIONS: CustomerWalletTransaction[] = [];

const transactionIcon = (
  type: CustomerWalletTransaction['type'],
): React.ComponentProps<typeof Feather>['name'] => {
  switch (type) {
    case 'Recharge':
      return 'plus-circle';
    case 'BookingPayment':
      return 'shopping-bag';
    case 'ReferralReward':
      return 'gift';
    case 'LoyaltyEarn':
      return 'award';
    case 'LoyaltyRedemption':
      return 'refresh-cw';
    case 'Refund':
      return 'rotate-ccw';
  }
};

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const errorMessage = (error: unknown) =>
  (error as {data?: {message?: string}})?.data?.message ||
  'Please try again in a moment.';

const CustomerWalletScreen = () => {
  const pendingRedemption = useRef<{points: string; requestId: string} | null>(null);
  const [amount, setAmount] = useState('');
  const [points, setPoints] = useState('');
  const [walletError, setWalletError] = useState('');
  const [amountError, setAmountError] = useState('');
  const [pointsError, setPointsError] = useState('');
  const [rechargeVisible, setRechargeVisible] = useState(false);
  const [redeemVisible, setRedeemVisible] = useState(false);
  const [activeView, setActiveView] = useState<'overview' | 'activity'>('overview');
  const [activityFilter, setActivityFilter] =
    useState<WalletActivityFilter>('All');
  const [draftActivityFilter, setDraftActivityFilter] =
    useState<WalletActivityFilter>(activityFilter);
  const [activitySearch, setActivitySearch] = useState('');
  const [filterVisible, setFilterVisible] = useState(false);
  const walletQuery = useGetMyWalletQuery();
  const refetchWallet = walletQuery.refetch;
  const [startRecharge, rechargeState] = useCreateWalletRechargeCheckoutMutation();
  const [redeemPoints, redeemState] = useRedeemWalletLoyaltyPointsMutation();
  const wallet = walletQuery.data?.data;
  const transactions = wallet?.transactions ?? EMPTY_TRANSACTIONS;
  const visibleTransactions = useMemo(() => {
    const term = activitySearch.trim().toLowerCase();
    return transactions.filter(transaction => {
      if (
        activityFilter === 'Credit' &&
        transaction.balanceChange <= 0
      ) {
        return false;
      }
      if (
        activityFilter === 'Debit' &&
        transaction.balanceChange >= 0
      ) {
        return false;
      }
      return (
        !term ||
        [
          transaction.description,
          transaction.type,
          transaction.createdAt,
          money(Math.abs(transaction.balanceChange)),
        ]
          .join(' ')
          .toLowerCase()
          .includes(term)
      );
    });
  }, [activityFilter, activitySearch, transactions]);

  useFocusEffect(
    useCallback(() => {
      refetchWallet();
    }, [refetchWallet]),
  );

  const recharge = async () => {
    setWalletError('');
    setAmountError('');
    const rechargeAmount = Number(amount);
    if (!Number.isFinite(rechargeAmount) || rechargeAmount < 100 || rechargeAmount > 50000) {
      setAmountError('Enter an amount between ₹100 and ₹50,000.');
      return;
    }
    try {
      const result = await startRecharge({amount: rechargeAmount}).unwrap();
      if (result.data.alreadyPaid) {
        await refetchWallet();
        setWalletError('This wallet recharge is already complete.');
        return;
      }
      if (!result.data.url) {
        throw new Error('Checkout URL is unavailable.');
      }
      await savePendingStripePayment({
        sessionId: result.data.sessionId,
        kind: 'wallet',
      });
      await Linking.openURL(result.data.url);
      setRechargeVisible(false);
    } catch (error) {
      setWalletError(errorMessage(error));
    }
  };

  const redeem = async () => {
    setWalletError('');
    setPointsError('');
    const pointCount = Number(points);
    if (!Number.isInteger(pointCount) || pointCount < 1) {
      setPointsError('Enter a whole number of points to convert.');
      return;
    }
    const requestId =
      pendingRedemption.current?.points === points
        ? pendingRedemption.current.requestId
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    pendingRedemption.current = {points, requestId};
    try {
      await redeemPoints({points: pointCount, requestId}).unwrap();
      setPoints('');
      pendingRedemption.current = null;
      await refetchWallet();
      setRedeemVisible(false);
    } catch (error) {
      setWalletError(errorMessage(error));
    }
  };

  const clearActivityFilters = () => {
    setActivityFilter('All');
    setDraftActivityFilter('All');
    setActivitySearch('');
  };

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={walletQuery.isFetching}
          onRefresh={() => {
            refetchWallet();
          }}
          tintColor={colors.primary}
        />
      }>
     
      {walletQuery.isError ||
      (walletError && !rechargeVisible && !redeemVisible) ? (
        <InfoMessage
          text={
            walletError ||
            'Wallet details could not be loaded. Pull down to retry.'
          }
          variant="error"
        />
      ) : null}
      <SegmentedTabs
        active={activeView}
        tabs={[
          {value: 'overview', label: 'Overview', icon: 'credit-card'},
          {value: 'activity', label: 'Activity', icon: 'activity'},
        ]}
        onChange={value => setActiveView(value as 'overview' | 'activity')}
      />
      {activeView === 'overview' ? (
        <>
      <Card style={styles.balanceCard}>
        <View style={styles.balancePanel}>
          <View style={styles.balanceHeader}>
            <View style={styles.balanceIcon}>
              <Feather name="credit-card" size={20} color={colors.white} />
            </View>
            <View style={styles.balanceCopy}>
              <Text style={styles.balanceLabel}>AVAILABLE BALANCE</Text>
              <Text style={styles.balance}>
                {wallet ? money(wallet.balance) : '—'}
              </Text>
            </View>
            <View style={styles.walletBadge}>
              <Text style={styles.walletBadgeText}>WALLET</Text>
            </View>
          </View>
          <View style={styles.balanceFooter}>
            <Feather
              name="shield"
              size={14}
              color="rgba(255,255,255,0.78)"
            />
            <Text style={styles.balanceFooterText}>
              Secure balance for eligible bookings
            </Text>
          </View>
        </View>
      </Card>
      <Card style={styles.loyaltyCard}>
        <View style={styles.loyaltyHeader}>
          <View style={styles.loyaltyIcon}>
            <Feather name="award" size={18} color={colors.primary} />
          </View>
          <View style={styles.loyaltyCopy}>
            <Text style={styles.cardTitle}>Loyalty points</Text>
            <Text style={styles.copy}>
              Earn 1 point per ₹100 actually paid.
            </Text>
          </View>
          <Text style={styles.points}>{wallet?.loyaltyPoints ?? '—'}</Text>
        </View>
        <View style={styles.loyaltyFooter}>
          <Text style={styles.loyaltyHint}>1 point = ₹1 wallet credit</Text>
          <ActionButton
            title="Convert points"
            onPress={() => {
              setWalletError('');
              setRedeemVisible(true);
            }}
            disabled={redeemState.isLoading || !wallet?.loyaltyPoints}
          />
        </View>
      </Card>
      <Card style={styles.rechargeCard}>
        <View style={styles.rechargeCopy}>
          <View style={styles.rechargeIcon}>
            <Feather name="plus" size={18} color={colors.primary} />
          </View>
          <View style={styles.loyaltyCopy}>
            <Text style={styles.cardTitle}>Add money</Text>
            <Text style={styles.copy}>Recharge from ₹100 to ₹50,000.</Text>
          </View>
        </View>
        <ActionButton
          title="Recharge wallet"
          onPress={() => {
            setWalletError('');
            setRechargeVisible(true);
          }}
          disabled={rechargeState.isLoading}
        />
      </Card>
        </>
      ) : (
        <>
      <View style={styles.activityHeading}>
        <View style={styles.activityHeadingCopy}>
          <Text style={styles.activityTitle}>Wallet activity</Text>
          <Text style={styles.activitySubtitle}>
            {visibleTransactions.length} transaction
            {visibleTransactions.length === 1 ? '' : 's'}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Refresh wallet activity"
          onPress={() => refetchWallet()}
          disabled={walletQuery.isFetching}
          style={styles.refreshButton}>
          <Feather name="refresh-cw" size={17} color={colors.primary} />
        </TouchableOpacity>
      </View>
      <SearchFilterBar
        value={activitySearch}
        onChangeText={setActivitySearch}
        placeholder="Search wallet activity"
        filterAccessibilityLabel={`Filter wallet activity, currently ${
          walletFilterOptions.find(option => option.value === activityFilter)
            ?.label
        }`}
        hasActiveFilters={activityFilter !== 'All'}
        onFilterPress={() => {
          setDraftActivityFilter(activityFilter);
          setFilterVisible(true);
        }}
      />
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilterText}>
            {
              walletFilterOptions.find(
                option => option.value === activityFilter,
              )?.label
            }
          </Text>
        </View>
      </View>
      <FilterBottomSheet
        visible={filterVisible}
        setVisible={setFilterVisible}
        title="Filter wallet activity"
        subtitle="Choose which balance changes to show"
        groups={[
          {
            key: 'activityType',
            title: 'Transaction type',
            value: draftActivityFilter,
            defaultValue: 'All',
            options: walletFilterOptions,
            onChange: value =>
              setDraftActivityFilter(
                walletFilterOptions.find(option => option.value === value)
                  ?.value ?? 'All',
              ),
          },
        ]}
        onApply={() => setActivityFilter(draftActivityFilter)}
        onReset={() => setActivityFilter('All')}
      />
      {walletQuery.isLoading ? (
        <Card style={styles.activityState}>
          <Text style={styles.copy}>Loading wallet activity…</Text>
        </Card>
      ) : walletQuery.isError ? null : transactions.length === 0 ? (
        <Card style={styles.activityState}>
          <View style={styles.emptyIcon}>
            <Feather name="activity" size={19} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>No wallet activity yet</Text>
          <Text style={styles.copy}>
            Recharges, payments and rewards will appear here.
          </Text>
        </Card>
      ) : visibleTransactions.length === 0 ? (
        <Card style={styles.activityState}>
          <View style={styles.emptyIcon}>
            <Feather name="search" size={19} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>No matching activity</Text>
          <Text style={styles.copy}>
            Try another search or transaction filter.
          </Text>
          <ActionButton title="Clear filters" onPress={clearActivityFilters} />
        </Card>
      ) : (
        <View style={styles.transactionList}>
          {visibleTransactions.map((transaction, index) => {
            const isCredit = transaction.balanceChange > 0;
            const isDebit = transaction.balanceChange < 0;
            return (
              <ListItemEntrance key={transaction._id} index={index}>
                <Card style={styles.transactionCard}>
                  <View
                    style={[
                      styles.transactionIcon,
                      isCredit
                        ? styles.transactionIconCredit
                        : isDebit
                        ? styles.transactionIconDebit
                        : styles.transactionIconNeutral,
                    ]}>
                    <Feather
                      name={transactionIcon(transaction.type)}
                      size={17}
                      color={
                        isCredit
                          ? colors.success
                          : isDebit
                          ? colors.danger
                          : colors.primary
                      }
                    />
                  </View>
                  <View style={styles.transactionText}>
                    <Text style={styles.transactionTitle} numberOfLines={2}>
                      {transaction.description}
                    </Text>
                    <Text style={styles.transactionDate}>
                      {new Date(transaction.createdAt).toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.transactionType}>
                      {transaction.type.replace(/([A-Z])/g, ' $1').trim()}
                    </Text>
                  </View>
                  <View style={styles.transactionAmount}>
                    <Text
                      style={[
                        styles.amount,
                        isCredit
                          ? styles.amountCredit
                          : isDebit
                          ? styles.amountDebit
                          : styles.amountNeutral,
                      ]}>
                      {isCredit ? '+' : isDebit ? '−' : ''}
                      {money(Math.abs(transaction.balanceChange))}
                    </Text>
                    {transaction.pointsChange !== 0 ? (
                      <Text style={styles.pointsChange}>
                        {transaction.pointsChange > 0 ? '+' : ''}
                        {transaction.pointsChange} pts
                      </Text>
                    ) : null}
                  </View>
                </Card>
              </ListItemEntrance>
            );
          })}
        </View>
      )}
        </>
      )}
      <BottomSheet
        visible={redeemVisible}
        setVisible={setRedeemVisible}
        onClose={() => {
          setPoints('');
          setPointsError('');
          setWalletError('');
        }}>
        <View style={styles.formSheet}>
          <View style={styles.sheetHandleContainer}>
            <View style={styles.sheetHandle} />
          </View>
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetIcon}>
                <Feather name="gift" size={19} color={colors.primary} />
              </View>
              <View style={styles.sheetHeading}>
                <Text style={styles.cardTitle}>Convert loyalty points</Text>
                <Text style={styles.copy}>
                  1 point becomes ₹1 of wallet credit.
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close points form"
                onPress={() => setRedeemVisible(false)}
                style={styles.sheetCloseButton}>
                <Feather name="x" size={19} color={colors.muted} />
              </TouchableOpacity>
            </View>
            <Text style={styles.sheetBalance}>
              Available points: {wallet?.loyaltyPoints ?? 0}
            </Text>
            <TextField
              accessibilityLabel="Loyalty points to convert"
              value={points}
              onChangeText={value => {
                setPoints(value);
                setPointsError('');
              }}
              keyboardType="number-pad"
              placeholder="Points to convert"
              invalid={Boolean(pointsError)}
              error={pointsError}
              style={styles.input}
            />
            {walletError ? (
              <InfoMessage text={walletError} variant="error" />
            ) : null}
            <ActionButton
              title={redeemState.isLoading ? 'Converting…' : 'Convert points'}
              onPress={redeem}
              disabled={redeemState.isLoading || !wallet?.loyaltyPoints}
            />
          </ScrollView>
        </View>
      </BottomSheet>
      <BottomSheet
        visible={rechargeVisible}
        setVisible={setRechargeVisible}
        onClose={() => {
          setAmount('');
          setAmountError('');
          setWalletError('');
        }}>
        <View style={styles.formSheet}>
          <View style={styles.sheetHandleContainer}>
            <View style={styles.sheetHandle} />
          </View>
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetIcon}>
                <Feather name="credit-card" size={19} color={colors.primary} />
              </View>
              <View style={styles.sheetHeading}>
                <Text style={styles.cardTitle}>Recharge wallet</Text>
                <Text style={styles.copy}>
                  Enter an amount from ₹100 to ₹50,000.
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close recharge form"
                onPress={() => setRechargeVisible(false)}
                style={styles.sheetCloseButton}>
                <Feather name="x" size={19} color={colors.muted} />
              </TouchableOpacity>
            </View>
            <TextField
              accessibilityLabel="Recharge amount"
              value={amount}
              onChangeText={value => {
                setAmount(value);
                setAmountError('');
              }}
              keyboardType="decimal-pad"
              placeholder="Amount in rupees"
              invalid={Boolean(amountError)}
              error={amountError}
              style={styles.input}
            />
            {walletError ? (
              <InfoMessage text={walletError} variant="error" />
            ) : null}
            <ActionButton
              title={
                rechargeState.isLoading
                  ? 'Opening secure checkout…'
                  : 'Continue to Stripe'
              }
              onPress={recharge}
              disabled={rechargeState.isLoading}
            />
          </ScrollView>
        </View>
      </BottomSheet>
    </Page>
  );
};

const styles = StyleSheet.create({
  copy: {fontSize: 12, lineHeight: 18, color: colors.muted},
  balanceCard: {
    overflow: 'hidden',
    padding: 0,
    borderRadius: 12,
  },
  balancePanel: {
    gap: 14,
    padding: 16,
    borderRadius: 12,
    backgroundColor: colors.primaryDark,
  },
  balanceHeader: {flexDirection: 'row', alignItems: 'center', gap: 12},
  balanceCopy: {flex: 1, gap: 4},
  balanceLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.72)',
  },
  walletBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  walletBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.white,
  },
  balanceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  balanceFooterText: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.78)',
  },
  balanceIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  balance: {fontSize: 28, fontWeight: '900', color: colors.white},
  loyaltyCard: {gap: 14, borderRadius: 12, paddingVertical: 16, padding: 12},
  loyaltyHeader: {flexDirection: 'row', alignItems: 'center', gap: 10},
  loyaltyIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  loyaltyCopy: {flex: 1, gap: 4},
  cardTitle: {fontSize: 16, fontWeight: '800', color: colors.ink},
  points: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    fontSize: 16,
    fontWeight: '900',
    color: colors.primaryDark,
  },
  loyaltyFooter: {gap: 10},
  loyaltyHint: {fontSize: 12, fontWeight: '700', color: colors.primaryDark},
  rechargeCard: {gap: 12, borderRadius: 12, paddingVertical: 16, padding: 12},
  rechargeCopy: {flexDirection: 'row', alignItems: 'center', gap: 10},
  rechargeIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  activityHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  activityHeadingCopy: {gap: 4},
  activityTitle: {fontSize: 18, fontWeight: '800', color: colors.ink},
  activitySubtitle: {fontSize: 10, fontWeight: '600', color: colors.muted},
  refreshButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  activeFilters: {flexDirection: 'row', alignItems: 'center', gap: 8},
  activeFilterLabel: {fontSize: 12, fontWeight: '600', color: colors.muted},
  activeFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
  },
  activeFilterText: {fontSize: 10, fontWeight: '800', color: colors.primaryDark},
  activityState: {alignItems: 'flex-start', gap: 10, borderRadius: 12, paddingVertical: 16, padding: 12},
  emptyIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  emptyTitle: {fontSize: 14, fontWeight: '800', color: colors.ink},
  transactionList: {gap: 10},
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    padding: 12,
  },
  transactionIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  transactionIconCredit: {backgroundColor: colors.successSoft},
  transactionIconDebit: {backgroundColor: colors.dangerSoft},
  transactionIconNeutral: {backgroundColor: colors.primarySoft},
  transactionText: {flex: 1, minWidth: 0, gap: 4},
  transactionTitle: {fontSize: 12, fontWeight: '800', color: colors.ink},
  transactionDate: {fontSize: 10, color: colors.muted},
  transactionType: {
    alignSelf: 'flex-start',
    marginTop: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.canvas,
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
  },
  transactionAmount: {alignItems: 'flex-end', gap: 4},
  amount: {fontSize: 12, fontWeight: '900'},
  amountCredit: {color: colors.success},
  amountDebit: {color: colors.danger},
  amountNeutral: {color: colors.ink},
  pointsChange: {fontSize: 10, fontWeight: '700', color: colors.primaryDark},
  formSheet: {
    maxHeight: '90%',
    paddingTop: 8,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: colors.surface,
  },
  sheetHandleContainer: {alignItems: 'center', paddingVertical: 6},
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  sheetScroll: {
    flexShrink: 1,
    maxHeight: '100%',
    backgroundColor: colors.surface,
  },
  sheetContent: {
    gap: 16,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 24,
    backgroundColor: colors.surface,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sheetIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  sheetHeading: {flex: 1, gap: 4},
  sheetCloseButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.surfaceMuted,
  },
  sheetBalance: {fontSize: 14, fontWeight: '700', color: colors.primaryDark},
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    color: colors.ink,
  },
});

export default CustomerWalletScreen;
