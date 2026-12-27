import React, {useMemo, useState} from 'react';
import {RefreshControl, Share, StyleSheet} from 'react-native';
import {
  ThemedText as Text,
  ThemedView as View,
} from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  FilterBottomSheet,
  IconActionButton,
  ListItemEntrance,
  Page,
  PageTitle,
  SearchFilterBar,
  SegmentedTabs,
} from '../../components/mobile/ui';
import {useGetMyPayrollQuery} from '../../store/worker.api';
import type {WorkerPayroll} from '../../store/worker.api';

type PayrollStatusFilter = 'All' | WorkerPayroll['status'];

const statusOptions: {label: string; value: PayrollStatusFilter}[] = [
  {label: 'All statuses', value: 'All'},
  {label: 'Draft', value: 'Draft'},
  {label: 'Approved', value: 'Approved'},
  {label: 'Paid', value: 'Paid'},
];

const EMPTY_PAYROLL: WorkerPayroll[] = [];

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

const WorkerPayslipsScreen = () => {
  const [status, setStatus] = useState<PayrollStatusFilter>('All');
  const [draftStatus, setDraftStatus] =
    useState<PayrollStatusFilter>(status);
  const [search, setSearch] = useState('');
  const [filterVisible, setFilterVisible] = useState(false);
  const payrollQuery = useGetMyPayrollQuery();
  const payroll = payrollQuery.data?.data ?? EMPTY_PAYROLL;
  const visiblePayroll = useMemo(() => {
    const term = search.trim().toLowerCase();
    return payroll.filter(record => {
      if (status !== 'All' && record.status !== status) return false;
      if (!term) return true;
      return [
        record.periodStart,
        record.periodEnd,
        record.status,
        record.paymentReference,
        record.incentiveNote,
        record.deductionNote,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [payroll, search, status]);
  const totalPaid = payroll
    .filter(record => record.status === 'Paid')
    .reduce((total, record) => total + record.netPay, 0);

  const sharePayslip = (record: WorkerPayroll) =>
    Share.share({
      title: 'CarWash payslip',
      message: [
        `Payslip ${record.periodStart} to ${record.periodEnd}`,
        `Status: ${record.status}`,
        `Monthly salary: ${money(record.monthlySalary)}`,
        `Base pay: ${money(record.basePay)}`,
        `Paid leave: ${record.paidLeaveDays} days`,
        `Unpaid leave: ${record.unpaidLeaveDays} days`,
        `Absent: ${record.absentDays} days`,
        `Overtime: ${record.overtimeHours}h (${money(record.overtimePay)})`,
        `Incentive: ${money(record.incentiveAmount || 0)}${
          record.incentiveNote ? ` (${record.incentiveNote})` : ''
        }`,
        `Deductions: ${money(record.deductions)}`,
        `Extra deduction: ${money(record.additionalDeductionAmount || 0)}${
          record.deductionNote ? ` (${record.deductionNote})` : ''
        }`,
        `Net pay: ${money(record.netPay)}`,
        record.paymentReference
          ? `Payment reference: ${record.paymentReference}`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });

  const clearFilters = () => {
    setStatus('All');
    setDraftStatus('All');
    setSearch('');
  };

  return (
    <Page
      listData={payrollQuery.isLoading || payrollQuery.isError ? [] : visiblePayroll}
      isLoading={payrollQuery.isLoading}
      isFetching={payrollQuery.isFetching}
      isError={payrollQuery.isError}
      errorMessage="Payroll records could not be loaded."
      emptyTitle={
        payroll.length ? 'No matching payslips' : 'No payslips available yet'
      }
      emptyMessage={
        payroll.length
          ? 'Try another search or payslip status.'
          : 'Your monthly payroll statements will appear here.'
      }
      emptyAction={
        payroll.length && (status !== 'All' || search.trim()) ? (
          <ActionButton title="Clear filters" onPress={clearFilters} />
        ) : undefined
      }
      listKeyExtractor={record => record._id}
      renderListItem={({item: record, index}) => (
        <ListItemEntrance index={index}>
          <Card style={styles.payslipCard}>
            <View style={styles.payslipHeader}>
              <View style={styles.periodIcon}>
                <Feather name="file-text" size={17} color={colors.primary} />
              </View>
              <View style={styles.periodCopy}>
                <Text style={styles.periodTitle}>
                  {record.periodStart} – {record.periodEnd}
                </Text>
                <Text style={styles.periodSubtitle}>Payroll period</Text>
              </View>
              <Text
                style={[
                  styles.statusBadge,
                  record.status === 'Paid'
                    ? styles.statusPaid
                    : record.status === 'Approved'
                    ? styles.statusApproved
                    : styles.statusDraft,
                ]}>
                {record.status}
              </Text>
            </View>
            <View style={styles.netPayPanel}>
              <Text style={styles.netPayLabel}>NET PAY</Text>
              <Text style={styles.netPayValue}>{money(record.netPay)}</Text>
            </View>
            <View style={styles.detailGrid}>
              <PayrollDetail label="Monthly salary" value={money(record.monthlySalary)} />
              <PayrollDetail label="Base pay" value={money(record.basePay)} />
              <PayrollDetail label="Absent days" value={String(record.absentDays)} />
              <PayrollDetail
                label="Paid / unpaid leave"
                value={`${record.paidLeaveDays} / ${record.unpaidLeaveDays} days`}
              />
              <PayrollDetail
                label="Overtime"
                value={`${record.overtimeHours}h · ${money(record.overtimePay)}`}
              />
              <PayrollDetail
                label="Incentive"
                value={`${money(record.incentiveAmount || 0)}${
                  record.incentiveNote ? ` · ${record.incentiveNote}` : ''
                }`}
              />
              <PayrollDetail label="Deductions" value={money(record.deductions)} />
              <PayrollDetail
                label="Extra deduction"
                value={`${money(record.additionalDeductionAmount || 0)}${
                  record.deductionNote ? ` · ${record.deductionNote}` : ''
                }`}
              />
            </View>
            {record.paymentReference ? (
              <View style={styles.referenceRow}>
                <Feather name="hash" size={13} color={colors.muted} />
                <Text style={styles.referenceText} numberOfLines={2}>
                  {record.paymentReference}
                </Text>
              </View>
            ) : null}
            {record.status === 'Paid' ? (
              <View style={styles.shareAction}>
                <IconActionButton
                  accessibilityLabel={`Share payslip for ${record.periodStart} to ${record.periodEnd}`}
                  icon="share-2"
                  onPress={() => sharePayslip(record)}
                  variant="primary"
                />
              </View>
            ) : null}
          </Card>
        </ListItemEntrance>
      )}
      refreshControl={
        <RefreshControl
          refreshing={payrollQuery.isFetching}
          onRefresh={() => {
            payrollQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }>
      <PageTitle
        title="Payslips"
        subtitle="Review your monthly payroll and payment details."
      />
      <SegmentedTabs
        active={status}
        tabs={[
          {value: 'All', label: 'All'},
          {value: 'Draft', label: 'Draft'},
          {value: 'Approved', label: 'Approved'},
          {value: 'Paid', label: 'Paid'},
        ]}
        onChange={value => {
          setStatus(value as PayrollStatusFilter);
          setDraftStatus(value as PayrollStatusFilter);
        }}
      />
      <Card style={styles.summaryCard}>
        <View style={styles.summaryIcon}>
          <Feather name="dollar-sign" size={18} color={colors.primary} />
        </View>
        <View style={styles.summaryCopy}>
          <Text style={styles.summaryLabel}>Total paid</Text>
          <Text style={styles.summaryValue}>{money(totalPaid)}</Text>
        </View>
        <View style={styles.recordCount}>
          <Text style={styles.recordCountValue}>{payroll.length}</Text>
          <Text style={styles.recordCountLabel}>records</Text>
        </View>
      </Card>
      <SearchFilterBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search payslips"
        filterAccessibilityLabel={`Filter payslips, currently ${
          statusOptions.find(option => option.value === status)?.label
        }`}
        hasActiveFilters={status !== 'All'}
        onFilterPress={() => {
          setDraftStatus(status);
          setFilterVisible(true);
        }}
      />
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilterText}>
            {statusOptions.find(option => option.value === status)?.label}
          </Text>
        </View>
      </View>
      <FilterBottomSheet
        visible={filterVisible}
        setVisible={setFilterVisible}
        title="Filter payslips"
        subtitle="Choose which payroll statuses to show"
        groups={[
          {
            key: 'status',
            title: 'Payslip status',
            value: draftStatus,
            defaultValue: 'All',
            options: statusOptions,
            onChange: value =>
              setDraftStatus(
                statusOptions.find(option => option.value === value)?.value ??
                  'All',
              ),
          },
        ]}
        onApply={() => setStatus(draftStatus)}
        onReset={() => setStatus('All')}
      />
    </Page>
  );
};

const PayrollDetail = ({label, value}: {label: string; value: string}) => (
  <View style={styles.detail}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 8,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  summaryCopy: {flex: 1, gap: 4},
  summaryLabel: {fontSize: 14, fontWeight: '700', color: colors.muted},
  summaryValue: {fontSize: 22, fontWeight: '900', color: colors.ink},
  recordCount: {
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  recordCountValue: {fontSize: 14, fontWeight: '800', color: colors.ink},
  recordCountLabel: {fontSize: 12, fontWeight: '700', color: colors.muted},
  activeFilters: {flexDirection: 'row', alignItems: 'center', gap: 8},
  activeFilterLabel: {fontSize: 12, fontWeight: '600', color: colors.muted},
  activeFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {fontSize: 12, fontWeight: '800', color: colors.primaryDark},
  payslipCard: {
    gap: 14,
    marginBottom: 10,
    borderRadius: 8,
    paddingVertical: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  payslipHeader: {flexDirection: 'row', alignItems: 'center', gap: 10},
  periodIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  periodCopy: {flex: 1, gap: 4},
  periodTitle: {fontSize: 16, fontWeight: '800', color: colors.ink},
  periodSubtitle: {fontSize: 12, color: colors.muted},
  statusBadge: {
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '800',
  },
  statusPaid: {color: colors.success, backgroundColor: colors.successSoft},
  statusApproved: {color: colors.info, backgroundColor: colors.infoSoft},
  statusDraft: {color: colors.warning, backgroundColor: colors.warningSoft},
  netPayPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  netPayLabel: {fontSize: 12, fontWeight: '800', color: colors.muted},
  netPayValue: {fontSize: 20, fontWeight: '900', color: colors.primaryDark},
  detailGrid: {flexDirection: 'row', flexWrap: 'wrap'},
  detail: {width: '50%', gap: 4, marginBottom: 10, paddingRight: 8},
  detailLabel: {fontSize: 12, fontWeight: '600', color: colors.muted},
  detailValue: {fontSize: 14, fontWeight: '700', color: colors.ink},
  referenceRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 6},
  referenceText: {flex: 1, fontSize: 12, color: colors.muted},
  shareAction: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});

export default WorkerPayslipsScreen;
