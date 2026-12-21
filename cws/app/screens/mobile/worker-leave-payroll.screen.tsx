import React, {useMemo, useState} from 'react';
import {RefreshControl, ScrollView, StyleSheet} from 'react-native';
import {
  ThemedText as Text,
  ThemedTouchableOpacity as TouchableOpacity,
  ThemedView as View,
} from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import {BottomSheet} from '../../components/bottomSheet/BottomSheet';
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
  TextField,
} from '../../components/mobile/ui';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';
import DateTimePicker, {
  DateType,
} from 'react-native-ui-datepicker';
import {
  useCancelLeaveMutation,
  useGetMyLeavesQuery,
  useRequestLeaveMutation,
} from '../../store/worker.api';
import type {WorkerLeaveRequest} from '../../store/worker.api';

type LeaveStatusFilter = 'All' | WorkerLeaveRequest['status'];

const leaveStatusOptions: {label: string; value: LeaveStatusFilter}[] = [
  {label: 'All statuses', value: 'All'},
  {label: 'Pending', value: 'Pending'},
  {label: 'Approved', value: 'Approved'},
  {label: 'Rejected', value: 'Rejected'},
  {label: 'Cancelled', value: 'Cancelled'},
];

const EMPTY_LEAVES: WorkerLeaveRequest[] = [];

const errorText = (error: unknown) => {
  const value = error as {data?: {message?: string}; message?: string};
  return value.data?.message || value.message || 'Request could not be completed.';
};

const WorkerLeavePayrollScreen = ({
  pauseTasksOnly = false,
}: {
  pauseTasksOnly?: boolean;
}) => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(now.getDate()).padStart(2, '0')}`;
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [datePickerField, setDatePickerField] = useState<'start' | 'end' | null>(
    null,
  );
  const [leaveType, setLeaveType] = useState<'Paid' | 'Unpaid'>('Paid');
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({
    startDate: '',
    endDate: '',
    reason: '',
  });
  const [requestFormVisible, setRequestFormVisible] = useState(false);
  const [activeView, setActiveView] = useState<'overview' | 'history'>('overview');
  const [status, setStatus] = useState<LeaveStatusFilter>('All');
  const [draftStatus, setDraftStatus] =
    useState<LeaveStatusFilter>(status);
  const [search, setSearch] = useState('');
  const [filterVisible, setFilterVisible] = useState(false);
  const [cancelingLeaveId, setCancelingLeaveId] = useState<string | null>(null);
  const leavesQuery = useGetMyLeavesQuery();
  const [requestLeave, requestState] = useRequestLeaveMutation();
  const [cancelLeave, cancelState] = useCancelLeaveMutation();
  const allLeaves = leavesQuery.data?.data ?? EMPTY_LEAVES;
  const leaves = pauseTasksOnly
    ? allLeaves.filter(leave => leave.requestType === 'TaskPause')
    : allLeaves;
  const visibleLeaves = useMemo(() => {
    const term = search.trim().toLowerCase();
    return leaves.filter(leave => {
      if (status !== 'All' && leave.status !== status) return false;
      if (!term) return true;
      return [
        leave.startDate,
        leave.endDate,
        leave.leaveType,
        leave.status,
        leave.reason,
        leave.reviewNote,
        leave.bookingId && typeof leave.bookingId === 'object'
          ? leave.bookingId.serviceNameSnapshot
          : '',
        leave.bookingId && typeof leave.bookingId === 'object'
          ? leave.bookingId.bookingTime
          : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [leaves, search, status]);
  const pendingCount = leaves.filter(leave => leave.status === 'Pending').length;
  const approvedCount = leaves.filter(
    leave => leave.status === 'Approved',
  ).length;

  const submit = async () => {
    setError('');
    const nextFieldErrors = {
      startDate: startDate ? '' : 'Choose a start date.',
      endDate: !endDate
        ? 'Choose an end date.'
        : startDate && endDate < startDate
        ? 'End date must be on or after the start date.'
        : '',
      reason: reason.trim() ? '' : 'Enter a reason for your leave.',
    };
    if (halfDay && startDate !== endDate) {
      nextFieldErrors.endDate = 'Half-day leave must be a single day.';
    }
    setFieldErrors(nextFieldErrors);
    if (Object.values(nextFieldErrors).some(Boolean)) {
      return;
    }
    try {
      await requestLeave({
        startDate,
        endDate,
        leaveType,
        halfDay,
        reason: reason.trim(),
      }).unwrap();
      setReason('');
      setHalfDay(false);
      setRequestFormVisible(false);
    } catch (requestError) {
      setError(errorText(requestError));
    }
  };

  const cancel = async (id: string) => {
    setError('');
    setCancelingLeaveId(id);
    try {
      await cancelLeave(id).unwrap();
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setCancelingLeaveId(null);
    }
  };

  const clearFilters = () => {
    setStatus('All');
    setDraftStatus('All');
    setSearch('');
  };

  return (
    <>
      <Page
        listData={
          leavesQuery.isLoading || leavesQuery.isError ? [] : visibleLeaves
        }
        isLoading={leavesQuery.isLoading}
        isFetching={leavesQuery.isFetching}
        isError={leavesQuery.isError}
        errorMessage={
          pauseTasksOnly
            ? 'Pause task requests could not be loaded.'
            : 'Leave requests could not be loaded.'
        }
        emptyTitle={
          pauseTasksOnly
            ? 'No pause task requests yet'
            : leaves.length
            ? 'No matching leave requests'
            : 'No leave requests yet'
        }
        emptyMessage={
          pauseTasksOnly
            ? 'Task pause requests and administrator decisions will appear here.'
            : leaves.length
            ? 'Try another search or leave status.'
            : 'Your leave requests and approval updates will appear here.'
        }
        emptyAction={
          leaves.length && (status !== 'All' || search.trim()) ? (
            <ActionButton title="Clear filters" onPress={clearFilters} />
          ) : undefined
        }
        listKeyExtractor={leave => leave._id}
        renderListItem={({item: leave, index}) => {
          const booking =
            leave.bookingId && typeof leave.bookingId === 'object'
              ? leave.bookingId
              : undefined;
          return (
            <ListItemEntrance index={index}>
              <Card style={styles.leaveCard}>
              <View style={styles.leaveCardHeader}>
                <View style={styles.dateIcon}>
                  <Feather
                    name="calendar"
                    size={17}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.leavePeriod}>
                  <Text style={styles.leaveDate}>
                    {pauseTasksOnly
                      ? booking?.serviceNameSnapshot || 'Paused task'
                      : leave.startDate === leave.endDate
                      ? leave.startDate
                      : `${leave.startDate} – ${leave.endDate}`}
                  </Text>
                  <Text style={styles.leaveMeta}>
                    {pauseTasksOnly
                      ? booking
                        ? `${booking.bookingDate.slice(0, 10)} · ${booking.bookingTime}`
                        : leave.startDate
                      : `${leave.leaveType} · ${leave.halfDay ? 'Half day' : 'Full day'}`}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.statusBadge,
                    leave.status === 'Approved'
                      ? styles.statusApproved
                      : leave.status === 'Rejected'
                      ? styles.statusRejected
                      : leave.status === 'Cancelled'
                      ? styles.statusCancelled
                      : styles.statusPending,
                  ]}>
                  {leave.status}
                </Text>
              </View>
              <Text style={styles.reason}>{leave.reason}</Text>
              {leave.reviewNote ? (
                <View style={styles.reviewNote}>
                  <Feather
                    name="message-circle"
                    size={14}
                    color={colors.muted}
                  />
                  <Text style={styles.reviewNoteText}>
                    Admin note: {leave.reviewNote}
                  </Text>
                </View>
              ) : null}
              {leave.status === 'Pending' ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Cancel leave request for ${leave.startDate}`}
                  accessibilityState={{
                    disabled: cancelState.isLoading,
                    busy:
                      cancelState.isLoading &&
                      cancelingLeaveId === leave._id,
                  }}
                  disabled={cancelState.isLoading}
                  onPress={() => cancel(leave._id)}
                  style={[
                    styles.cancelButton,
                    cancelState.isLoading && styles.disabled,
                  ]}>
                  {cancelState.isLoading &&
                  cancelingLeaveId === leave._id ? (
                    <MotionAwareActivityIndicator color={colors.danger} />
                  ) : (
                    <>
                      <Feather
                        name="x-circle"
                        size={16}
                        color={colors.danger}
                      />
                      <Text style={styles.cancelButtonText}>
                        Cancel request
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : null}
            </Card>
          </ListItemEntrance>
          );
        }}
        refreshControl={
          <RefreshControl
            refreshing={leavesQuery.isFetching}
            onRefresh={() => {
              leavesQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }>
        
        {error && !requestFormVisible ? (
          <InfoMessage text={error} variant="error" />
        ) : null}
        {!pauseTasksOnly ? (
          <SegmentedTabs
            active={activeView}
            tabs={[
              {value: 'overview', label: 'Overview', icon: 'calendar'},
              {value: 'history', label: 'My requests', icon: 'list'},
            ]}
            onChange={value => setActiveView(value as 'overview' | 'history')}
          />
        ) : null}
        {activeView === 'overview' && !pauseTasksOnly ? (
          <>
        <Card style={styles.summaryCard}>
          <View style={styles.summaryIcon}>
            <Feather name="calendar" size={18} color={colors.primary} />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryLabel}>
              {pauseTasksOnly ? 'Pause task requests' : 'Leave requests'}
            </Text>
            <Text style={styles.summaryCount}>{leaves.length}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryStat}>
            <Text style={styles.summaryStatValue}>{pendingCount}</Text>
            <Text style={styles.summaryStatLabel}>Pending</Text>
          </View>
          <View style={styles.summaryStat}>
            <Text style={styles.summaryStatValue}>{approvedCount}</Text>
            <Text style={styles.summaryStatLabel}>Approved</Text>
          </View>
        </Card>
          </>
        ) : (
          <>
        <View style={styles.listHeading}>
          <Text style={styles.listTitle}>
            {pauseTasksOnly ? 'My pause task requests' : 'My leave requests'}
          </Text>
          <Text style={styles.listCount}>{visibleLeaves.length}</Text>
        </View>
        <SearchFilterBar
          value={search}
          onChangeText={setSearch}
          placeholder={pauseTasksOnly ? 'Search pause requests' : 'Search leave requests'}
          filterAccessibilityLabel={`Filter ${pauseTasksOnly ? 'pause task' : 'leave'} requests, currently ${
            leaveStatusOptions.find(option => option.value === status)?.label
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
              {leaveStatusOptions.find(option => option.value === status)?.label}
            </Text>
          </View>
        </View>
        <FilterBottomSheet
          visible={filterVisible}
          setVisible={setFilterVisible}
          title={pauseTasksOnly ? 'Filter pause task requests' : 'Filter leave requests'}
          subtitle="Choose which approval statuses to show"
          groups={[
            {
              key: 'status',
              title: pauseTasksOnly ? 'Pause request status' : 'Leave status',
              value: draftStatus,
              defaultValue: 'All',
              options: leaveStatusOptions,
              onChange: value =>
                setDraftStatus(
                  leaveStatusOptions.find(option => option.value === value)
                    ?.value ?? 'All',
                ),
            },
          ]}
          onApply={() => setStatus(draftStatus)}
          onReset={() => setStatus('All')}
        />
          </>
        )}
      </Page>

      {!pauseTasksOnly ? (
        <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Apply for leave"
        activeOpacity={0.88}
        disabled={requestState.isLoading}
        onPress={() => {
          setError('');
          setRequestFormVisible(true);
        }}
        style={[
          styles.floatingAction,
          requestState.isLoading && styles.disabled,
        ]}
      >
        <Feather name="plus" size={18} color={colors.white} />
        <Text style={styles.floatingActionText}>Apply for leave</Text>
      </TouchableOpacity>

      <BottomSheet
        visible={requestFormVisible}
        setVisible={setRequestFormVisible}
        onClose={() => {
          setStartDate('');
          setEndDate('');
          setLeaveType('Paid');
          setHalfDay(false);
          setReason('');
          setError('');
          setFieldErrors({startDate: '', endDate: '', reason: ''});
        }}>
        <View style={styles.formSheet}>
          <View style={styles.sheetHandleContainer}>
            <View style={styles.sheetHandle} />
          </View>
          <ScrollView
            style={styles.formSheetScroll}
            contentContainerStyle={styles.formSheetContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}>
            <Card style={styles.formCard}>
              <View style={styles.formHeader}>
                <View style={styles.formIcon}>
                  <Feather name="calendar" size={18} color={colors.primary} />
                </View>
                <View style={styles.formHeaderCopy}>
                  <Text style={styles.formTitle}>Apply for leave</Text>
                  <Text style={styles.helper}>
                    Select a date range for multiple days. Admin approval is
                    required.
                  </Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close leave request form"
                  onPress={() => setRequestFormVisible(false)}
                  style={styles.formCloseButton}>
                  <Feather name="x" size={19} color={colors.muted} />
                </TouchableOpacity>
              </View>
              {error ? <InfoMessage text={error} variant="error" /> : null}
              <Text style={styles.label}>From</Text>
              <ActionButton
                title={startDate || 'Choose start date'}
                variant="secondary"
                onPress={() => setDatePickerField('start')}
              />
              {fieldErrors.startDate ? (
                <Text style={styles.fieldError}>{fieldErrors.startDate}</Text>
              ) : null}
              <Text style={styles.label}>To</Text>
              <ActionButton
                title={endDate || 'Choose end date'}
                variant="secondary"
                onPress={() => setDatePickerField('end')}
              />
              {fieldErrors.endDate ? (
                <Text style={styles.fieldError}>{fieldErrors.endDate}</Text>
              ) : null}
              <Text style={styles.label}>Leave type</Text>
              <View style={styles.choices}>
                {(['Paid', 'Unpaid'] as const).map(type => (
                  <TouchableOpacity
                    key={type}
                    accessibilityRole="button"
                    accessibilityState={{selected: leaveType === type}}
                    onPress={() => setLeaveType(type)}
                    style={[
                      styles.choice,
                      leaveType === type && styles.choiceActive,
                    ]}>
                    <Text
                      style={[
                        styles.choiceText,
                        leaveType === type && styles.choiceTextActive,
                      ]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  accessibilityRole="checkbox"
                  accessibilityState={{checked: halfDay}}
                  onPress={() => setHalfDay(value => !value)}
                  style={[styles.choice, halfDay && styles.choiceActive]}>
                  <Text
                    style={[
                      styles.choiceText,
                      halfDay && styles.choiceTextActive,
                    ]}>
                    {halfDay ? 'Half day ✓' : 'Full day'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.label}>Reason</Text>
              <TextField
                label={null}
                value={reason}
                onChangeText={value => {
                  setReason(value);
                  setFieldErrors(old => ({...old, reason: ''}));
                }}
                placeholder="Tell admin why you need leave"
                multiline
                maxLength={1000}
                style={styles.reasonInput}
                textAlignVertical="top"
                invalid={Boolean(fieldErrors.reason)}
                error={fieldErrors.reason}
              />
              <ActionButton
                title={
                  requestState.isLoading ? 'Submitting...' : 'Submit request'
                }
                onPress={submit}
                disabled={requestState.isLoading}
              />
            </Card>
          </ScrollView>
        </View>
      </BottomSheet>
      <BottomSheet
        visible={datePickerField !== null}
        setVisible={visible => {
          if (!visible) setDatePickerField(null);
        }}
      >
        <View style={styles.datePicker}>
          <DateTimePicker
            mode="single"
            date={
              datePickerField === 'end'
                ? endDate || startDate
                : startDate
            }
            minDate={
              datePickerField === 'end' && startDate
                ? new Date(`${startDate}T00:00:00`)
                : new Date(`${today}T00:00:00`)
            }
            onChange={({date}: {date?: DateType}) => {
              if (!date) return;
              const selected = `${new Date(String(date)).getFullYear()}-${String(
                new Date(String(date)).getMonth() + 1,
              ).padStart(2, '0')}-${String(
                new Date(String(date)).getDate(),
              ).padStart(2, '0')}`;
              if (datePickerField === 'start') {
                setStartDate(selected);
                if (selected > endDate) setEndDate(selected);
              } else {
                setEndDate(selected);
              }
              setFieldErrors(old => ({
                ...old,
                ...(datePickerField === 'start'
                  ? {startDate: ''}
                  : {endDate: ''}),
              }));
            }}
          />
          <ActionButton
            title="Done"
            onPress={() => setDatePickerField(null)}
          />
        </View>
      </BottomSheet>
        </>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  floatingAction: {
    position: 'absolute',
    right: 16,
    bottom: 18,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: colors.primary,
    shadowColor: '#183F49',
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: {width: 0, height: 6},
    elevation: 8,
  },
  floatingActionText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.white,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    paddingVertical: 16,
    padding: 12,
  },
  summaryIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  summaryCopy: {flex: 1, gap: 2},
  summaryLabel: {fontSize: 10, fontWeight: '700', color: colors.muted},
  summaryCount: {fontSize: 18, fontWeight: '900', color: colors.ink},
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 38,
    backgroundColor: colors.border,
  },
  summaryStat: {alignItems: 'center', gap: 2, minWidth: 48},
  summaryStatValue: {fontSize: 14, fontWeight: '800', color: colors.ink},
  summaryStatLabel: {fontSize: 10, fontWeight: '700', color: colors.muted},
  listHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  listTitle: {fontSize: 16, fontWeight: '800', color: colors.ink},
  listCount: {fontSize: 12, fontWeight: '700', color: colors.muted},
  activeFilters: {flexDirection: 'row', alignItems: 'center', gap: 8},
  activeFilterLabel: {fontSize: 12, fontWeight: '600', color: colors.muted},
  activeFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {fontSize: 10, fontWeight: '800', color: colors.primaryDark},
  leaveCard: {
    gap: 12,
    borderRadius: 16,
    paddingVertical: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5EDF2',
  },
  leaveCardHeader: {flexDirection: 'row', alignItems: 'center', gap: 10},
  dateIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  leavePeriod: {flex: 1, gap: 4},
  leaveDate: {fontSize: 14, fontWeight: '800', color: colors.ink},
  leaveMeta: {fontSize: 10, fontWeight: '600', color: colors.muted},
  statusBadge: {
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    fontSize: 10,
    fontWeight: '800',
  },
  statusPending: {color: colors.warning, backgroundColor: colors.warningSoft},
  statusApproved: {color: colors.success, backgroundColor: colors.successSoft},
  statusRejected: {color: colors.danger, backgroundColor: colors.dangerSoft},
  statusCancelled: {color: colors.muted, backgroundColor: colors.canvas},
  reason: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink,
    backgroundColor: colors.canvas,
    borderRadius: 10,
    padding: 10,
  },
  reviewNote: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  reviewNoteText: {flex: 1, fontSize: 12, lineHeight: 16, color: colors.muted},
  cancelButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
    borderWidth: 1,
    borderColor: colors.dangerSoft,
    borderRadius: 12,
    backgroundColor: colors.dangerSoft,
  },
  cancelButtonText: {fontSize: 12, fontWeight: '800', color: colors.danger},
  formSheet: {
    maxHeight: '100%',
    paddingTop: 8,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  sheetHandleContainer: {alignItems: 'center', paddingTop: 2, paddingBottom: 8},
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  formSheetScroll: {flexShrink: 1, maxHeight: '100%'},
  formSheetContent: {paddingHorizontal: 16, paddingBottom: 24},
  formCard: {gap: 4, borderRadius: 12, paddingVertical: 16, padding: 12},
  formHeader: {flexDirection: 'row', alignItems: 'center', gap: 10},
  formHeaderCopy: {flex: 1, gap: 4},
  formIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  formTitle: {fontSize: 16, fontWeight: '800', color: colors.ink},
  formCloseButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.canvas,
  },
  helper: {fontSize: 12, lineHeight: 18, color: colors.muted},
  label: {
    marginTop: 12,
    marginBottom: 6,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
  },
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6},
  datePicker: {padding: 12},
  fieldError: {color: colors.danger, fontSize: 12, marginTop: 4},
  choice: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  choiceActive: {borderColor: colors.primary, backgroundColor: colors.primarySoft},
  choiceText: {fontSize: 12, fontWeight: '700', color: colors.muted},
  choiceTextActive: {color: colors.primaryDark},
  reasonInput: {minHeight: 88, paddingTop: 12},
  disabled: {opacity: 0.5},
});

export default WorkerLeavePayrollScreen;
