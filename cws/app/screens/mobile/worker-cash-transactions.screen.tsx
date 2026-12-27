import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet,  } from 'react-native';
import { ThemedText as Text, ThemedView as View } from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  DetailsSheet,
  FilterBottomSheet,
  ListItemTouchableOpacity,
  Page,
  SearchFilterBar,
  SegmentedTabs,
} from '../../components/mobile/ui';
import {
  useGetMyCashTransactionsQuery,
  WorkerCashTransaction,
} from '../../store/worker.api';

type StatusFilter = '' | 'Pending' | 'Paid' | 'Failed' | 'Refunded';
const statusFilters: { label: string; value: StatusFilter }[] = [
  { label: 'All', value: '' },
  { label: 'Received', value: 'Paid' },
  { label: 'Pending', value: 'Pending' },
  { label: 'Failed', value: 'Failed' },
  { label: 'Refunded', value: 'Refunded' },
];

const formatMoney = (amount: number) => `₹${Number(amount || 0).toFixed(2)}`;

const formatDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

const formatDateTime = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const transactionStatusLabel = (status: string) =>
  status === 'Paid' ? 'Received' : status;

const transactionStatusIcon = (status: string) => {
  switch (status) {
    case 'Paid':
      return 'check-circle';
    case 'Pending':
      return 'clock';
    case 'Failed':
      return 'x-circle';
    case 'Refunded':
      return 'corner-up-left';
    default:
      return 'help-circle';
  }
};

const transactionStatusColor = (status: string) => {
  switch (status) {
    case 'Paid':
      return colors.success;
    case 'Pending':
      return '#A15C00';
    case 'Failed':
      return colors.danger;
    case 'Refunded':
      return '#6941C6';
    default:
      return colors.muted;
  }
};

const WorkerCashTransactionsScreen = () => {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<StatusFilter>('');
  const [draftStatus, setDraftStatus] = useState<StatusFilter>(status);
  const [filterVisible, setFilterVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedTransaction, setSelectedTransaction] =
    useState<WorkerCashTransaction | null>(null);
  const [transactions, setTransactions] = useState<WorkerCashTransaction[]>([]);
  const { data, isLoading, isFetching, isError, refetch } =
    useGetMyCashTransactionsQuery({
      page,
      limit: 20,
      ...(status ? { status } : {}),
    });
  useEffect(() => {
    const next = data?.data ?? [];
    setTransactions(previous =>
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
  const visibleTransactions = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return transactions;
    return transactions.filter(transaction =>
      [
        formatMoney(transaction.amount),
        transaction.status,
        transaction.reference,
        transaction.customerId?.name,
        transaction.customerId?.phone,
        transaction.customerId?.email,
        transaction.bookingId?.serviceNameSnapshot,
        transaction.bookingId?.bookingDate,
        transaction.bookingId?.bookingTime,
        transaction.bookingId?.status,
        transaction.bookingId?.carId?.registrationNumber,
        transaction.bookingId?.carId?.make,
        transaction.bookingId?.carId?.model,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [search, transactions]);
  const summary = data?.meta?.summary;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? 1);

  return (
    <Page
      listData={isLoading || isError ? [] : visibleTransactions}
      isLoading={isLoading}
      isFetching={isFetching}
      isError={isError}
      errorMessage="Cash transactions could not be loaded. Pull down to retry."
      emptyTitle={
        search.trim() || status
          ? 'No matching transactions'
          : 'No cash transactions yet'
      }
      emptyMessage={
        search.trim() || status
          ? 'Try another search or transaction status filter.'
          : 'Cash collections for your assigned bookings will appear here.'
      }
      emptyAction={
        search.trim() || status ? (
          <ActionButton
            title="Clear filters"
            onPress={() => {
              setStatus('');
              setDraftStatus('');
              setSearch('');
              setPage(1);
            }}
          />
        ) : undefined
      }
      listKeyExtractor={transaction => transaction._id}
      renderListItem={({ item, index }) => (
        <CashTransactionRow
          transaction={item}
          entranceIndex={index}
          onPress={() => setSelectedTransaction(item)}
        />
      )}
      onEndReached={() => {
        if (!isFetching && page < totalPages) {
          setPage(current => current + 1);
        }
      }}
      refreshControl={
        <RefreshControl
          refreshing={isFetching}
          onRefresh={async () => {
            await refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.summary}>
        <SummaryValue
          icon="dollar-sign"
          label="Cash received"
          value={formatMoney(summary?.paidAmount ?? 0)}
        />
        <SummaryValue
          icon="check-circle"
          label="Transactions"
          value={String(summary?.transactionCount ?? 0)}
        />
        <SummaryValue
          icon="rotate-ccw"
          label="Refunded"
          value={formatMoney(summary?.refundedAmount ?? 0)}
        />
      </View>
      <SegmentedTabs
        active={status || 'All'}
        tabs={[
          {value: 'All', label: 'All'},
          {value: 'Paid', label: 'Received'},
          {value: 'Pending', label: 'Pending'},
          {value: 'Refunded', label: 'Refunded'},
        ]}
        onChange={value => {
          setStatus(value === 'All' ? '' : value as StatusFilter);
          setDraftStatus(value === 'All' ? '' : value as StatusFilter);
          setPage(1);
        }}
      />
      <SearchFilterBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search cash transactions"
        filterAccessibilityLabel={`Filter cash transactions, currently ${
          statusFilters.find(filter => filter.value === status)?.label || 'All'
        }`}
        hasActiveFilters={Boolean(status)}
        onFilterPress={() => {
          setDraftStatus(status);
          setFilterVisible(true);
        }}
      />
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilterText}>
            {statusFilters.find(filter => filter.value === status)?.label ||
              'All'}
          </Text>
        </View>
      </View>
      <FilterBottomSheet
        visible={filterVisible}
        setVisible={setFilterVisible}
        title="Filter transactions"
        subtitle="Choose which cash transaction statuses to show"
        groups={[
          {
            key: 'status',
            title: 'Transaction status',
            value: draftStatus,
            defaultValue: '',
            options: statusFilters,
            onChange: value =>
              setDraftStatus(
                statusFilters.find(filter => filter.value === value)?.value ||
                  '',
              ),
          },
        ]}
        onApply={() => {
          setStatus(draftStatus);
          setPage(1);
        }}
        onReset={() => {
          setStatus('');
          setPage(1);
        }}
      />

      {null}

      <DetailsSheet
        visible={Boolean(selectedTransaction)}
        setVisible={visible => !visible && setSelectedTransaction(null)}
        title="Cash transaction details"
      >
        {selectedTransaction ? (
          <>
            <Card style={styles.detailHero}>
              <View style={styles.detailHeroHeader}>
                <View style={styles.detailHeroIcon}>
                  <Feather
                    name="dollar-sign"
                    size={21}
                    color={colors.primary}
                  />
                </View>
                <TransactionStatusPill
                  status={selectedTransaction.status}
                />
              </View>
              <Text style={styles.detailHeroAmount}>
                {formatMoney(selectedTransaction.amount)}
              </Text>
              <Text style={styles.detailHeroTitle} numberOfLines={2}>
                {selectedTransaction.bookingId?.serviceNameSnapshot ||
                  'Cash payment'}
              </Text>
              <Text style={styles.detailHeroCopy}>
                Cash collection ·{' '}
                {formatDateTime(selectedTransaction.createdAt)}
              </Text>
            </Card>
            <Card style={styles.detailCard}>
              <DetailCardHeading icon="credit-card" title="Payment details" />
              <TransactionDetail
                title="Recorded on"
                value={formatDateTime(selectedTransaction.createdAt)}
              />
              {selectedTransaction.verifiedAt ? (
                <TransactionDetail
                  title="Verified on"
                  value={formatDateTime(selectedTransaction.verifiedAt)}
                />
              ) : null}
              {selectedTransaction.reference ? (
                <TransactionDetail
                  title="Reference"
                  value={selectedTransaction.reference}
                />
              ) : null}
              {selectedTransaction.recordedByWorker?.name ||
              selectedTransaction.recordedBy?.name ? (
                <TransactionDetail
                  title="Recorded by"
                  value={
                    selectedTransaction.recordedByWorker?.name ||
                    selectedTransaction.recordedBy?.name
                  }
                />
              ) : null}
            </Card>
            {selectedTransaction.status === 'Refunded' ? (
              <Card style={styles.detailCard}>
                <DetailCardHeading icon="rotate-ccw" title="Refund details" />
                {selectedTransaction.refundedAt ? (
                  <TransactionDetail
                    title="Refunded on"
                    value={formatDateTime(selectedTransaction.refundedAt)}
                  />
                ) : null}
                {selectedTransaction.refundReference ? (
                  <TransactionDetail
                    title="Refund reference"
                    value={selectedTransaction.refundReference}
                  />
                ) : null}
                {selectedTransaction.refundReason ? (
                  <TransactionDetail
                    title="Refund reason"
                    value={selectedTransaction.refundReason}
                  />
                ) : null}
              </Card>
            ) : null}
            {selectedTransaction.bookingId ? (
              <Card style={styles.detailCard}>
                <DetailCardHeading icon="calendar" title="Booking details" />
                <TransactionDetail
                  title="Service"
                  value={
                    selectedTransaction.bookingId.serviceNameSnapshot ||
                    'Car wash'
                  }
                />
                <TransactionDetail
                  title="Vehicle"
                  value={
                    [
                      selectedTransaction.bookingId.carId?.registrationNumber,
                      selectedTransaction.bookingId.carId?.make,
                      selectedTransaction.bookingId.carId?.model,
                    ]
                      .filter(Boolean)
                      .join(' ') || '—'
                  }
                />
                <TransactionDetail
                  title="Booking status"
                  value={selectedTransaction.bookingId.status}
                />
                <TransactionDetail
                  title="Scheduled for"
                  value={`${formatDate(
                    selectedTransaction.bookingId.bookingDate,
                  )} · ${selectedTransaction.bookingId.bookingTime}`}
                />
                <TransactionDetail
                  title="Customer"
                  value={selectedTransaction.customerId?.name}
                />
                <TransactionDetail
                  title="Contact"
                  value={
                    selectedTransaction.customerId?.phone ||
                    selectedTransaction.customerId?.email
                  }
                />
              </Card>
            ) : null}
          </>
        ) : null}
      </DetailsSheet>
    </Page>
  );
};

const CashTransactionRow = ({
  transaction,
  onPress,
  entranceIndex,
}: {
  transaction: WorkerCashTransaction;
  onPress: () => void;
  entranceIndex: number;
}) => {
  const vehicle = [
    transaction.bookingId?.carId?.registrationNumber,
    transaction.bookingId?.carId?.make,
    transaction.bookingId?.carId?.model,
  ]
    .filter(Boolean)
    .join(' ');
  const title = transaction.bookingId?.serviceNameSnapshot || 'Cash payment';
  return (
    <Card style={styles.transactionCard}>
      <ListItemTouchableOpacity
        accessibilityLabel={`View ${formatMoney(
          transaction.amount,
        )} cash transaction details`}
        entranceIndex={entranceIndex}
        onPress={onPress}
        style={styles.transactionDetailsTap}
      >
        <View style={styles.transactionHeader}>
          <View style={styles.amountGroup}>
            <View style={styles.cashIcon}>
              <Feather name="dollar-sign" size={19} color={colors.primary} />
            </View>
            <View style={styles.amountCopy}>
              <Text style={styles.amountLabel}>TRANSACTION AMOUNT</Text>
              <Text style={styles.amount} numberOfLines={1}>
                {formatMoney(transaction.amount)}
              </Text>
            </View>
          </View>
          <TransactionStatusPill status={transaction.status} />
        </View>
        <Text style={styles.transactionTitle} numberOfLines={2}>
          {title}
        </Text>
        <View style={styles.transactionMetaRow}>
          <TransactionMeta
            icon="user"
            value={transaction.customerId?.name || 'Customer'}
          />
          <TransactionMeta
            icon="clock"
            value={formatDateTime(transaction.createdAt)}
          />
        </View>
        {vehicle ? (
          <TransactionMeta icon="truck" value={vehicle} />
        ) : null}
        {transaction.recordedByWorker?.name || transaction.recordedBy?.name ? (
          <TransactionMeta
            icon="user-check"
            value={`Recorded by ${
              transaction.recordedByWorker?.name ||
              transaction.recordedBy?.name
            }`}
          />
        ) : null}
        <View style={styles.viewDetails}>
          <Text style={styles.viewDetailsText}>View full details</Text>
          <Feather name="chevron-right" size={16} color={colors.primary} />
        </View>
      </ListItemTouchableOpacity>
    </Card>
  );
};

const TransactionStatusPill = ({status}: {status: string}) => (
  <View
    style={[
      styles.statusPill,
      status === 'Paid' && styles.statusPaid,
      status === 'Pending' && styles.statusPending,
      status === 'Failed' && styles.statusFailed,
      status === 'Refunded' && styles.statusRefunded,
    ]}
  >
    <Feather
      name={transactionStatusIcon(status)}
      size={12}
      color={transactionStatusColor(status)}
    />
    <Text
      style={[
        styles.statusText,
        status === 'Paid' && styles.statusPaidText,
        status === 'Pending' && styles.statusPendingText,
        status === 'Failed' && styles.statusFailedText,
        status === 'Refunded' && styles.statusRefundedText,
      ]}
    >
      {transactionStatusLabel(status)}
    </Text>
  </View>
);

const TransactionMeta = ({icon, value}: {icon: string; value: string}) => (
  <View style={styles.transactionMeta}>
    <Feather name={icon} size={13} color={colors.muted} />
    <Text style={styles.transactionMetaText} numberOfLines={1}>
      {value}
    </Text>
  </View>
);

const DetailCardHeading = ({
  icon,
  title,
}: {
  icon: string;
  title: string;
}) => (
  <View style={styles.detailCardHeading}>
    <View style={styles.detailIcon}>
      <Feather name={icon} size={15} color={colors.primary} />
    </View>
    <Text style={styles.detailCardTitle}>{title}</Text>
  </View>
);

const SummaryValue = ({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: string;
}) => (
  <Card style={styles.summaryCard}>
    <View style={styles.summaryIcon}>
      <Feather name={icon} size={14} color={colors.primary} />
    </View>
    <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
      {value}
    </Text>
    <Text style={styles.summaryLabel} numberOfLines={1}>
      {label}
    </Text>
  </Card>
);

const TransactionDetail = ({
  title,
  value,
}: {
  title: string;
  value?: string;
}) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel} numberOfLines={2}>
      {title}
    </Text>
    <Text style={styles.detailValue} selectable>
      {value || '—'}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', gap: 8 },
  summaryCard: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  summaryIcon: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  summaryValue: { fontSize: 14, fontWeight: '800', color: colors.ink },
  summaryLabel: { fontSize: 10, fontWeight: '600', color: colors.muted },
  activeFilters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activeFilterLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  activeFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  transactionCard: {
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E6EDF2',
    backgroundColor: '#FFFFFF',
    shadowColor: '#17324D',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: {width: 0, height: 4},
    elevation: 2,
  },
  transactionDetailsTap: {gap: 10},
  transactionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  amountGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  amountCopy: { flex: 1, minWidth: 0, gap: 2 },
  amountLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: colors.muted,
  },
  cashIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.infoSoft,
  },
  amount: { fontSize: 22, fontWeight: '900', color: colors.ink, flexShrink: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.canvas,
  },
  statusText: { fontSize: 10, fontWeight: '800' },
  statusPaid: { backgroundColor: colors.successSoft },
  statusPending: { backgroundColor: colors.warningSoft },
  statusFailed: { backgroundColor: colors.dangerSoft },
  statusRefunded: { backgroundColor: '#F4EBFF' },
  statusPaidText: { color: colors.success },
  statusPendingText: { color: colors.warning },
  statusFailedText: { color: colors.danger },
  statusRefundedText: { color: '#6941C6' },
  transactionTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  copy: { fontSize: 12, lineHeight: 18, color: colors.muted },
  transactionMetaRow: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
  },
  transactionMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  transactionMetaText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  viewDetails: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  viewDetailsText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pageButton: { flex: 1 },
  pageText: { fontSize: 12, color: colors.muted },
  emptyCard: { alignItems: 'flex-start', gap: 10, borderRadius: 8 },
  emptyIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  detailHero: {
    gap: 10,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  detailHeroIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailHeroAmount: {
    marginTop: 2,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    color: colors.ink,
  },
  detailHeroTitle: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: colors.ink },
  detailHeroCopy: { fontSize: 12, lineHeight: 18, color: colors.muted },
  detailCard: {
    gap: 0,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailCardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  detailIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.infoSoft,
  },
  detailCardTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  detailRow: {
    minHeight: 58,
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: colors.muted },
  detailValue: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 18,
    color: colors.ink,
    fontWeight: '700',
  },
});

export default WorkerCashTransactionsScreen;
