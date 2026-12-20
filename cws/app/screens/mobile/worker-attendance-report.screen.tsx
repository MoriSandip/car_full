import React, {useMemo, useState} from 'react';
import {RefreshControl, StyleSheet} from 'react-native';
import {
  ThemedText as Text,
  ThemedTouchableOpacity as TouchableOpacity,
  ThemedView as View,
} from '../../components/mobile/themed';
import RemoteImage from '../../components/mobile/RemoteImage';
import Feather from 'react-native-vector-icons/Feather';
import {
  Card,
  colors,
  DetailsSheet,
  FilterBottomSheet,
  ListItemTouchableOpacity,
  Page,
  PageTitle,
  SearchFilterBar,
  SegmentedTabs,
} from '../../components/mobile/ui';
import {useGetMyAttendanceHistoryQuery} from '../../store/worker.api';
import {WorkerAttendance} from '../../store/types';

type AttendanceStatusFilter = 'All' | 'Complete' | 'In progress';

const statusOptions: {label: string; value: AttendanceStatusFilter}[] = [
  {label: 'All statuses', value: 'All'},
  {label: 'Complete', value: 'Complete'},
  {label: 'In progress', value: 'In progress'},
];

const EMPTY_RECORDS: WorkerAttendance[] = [];

const formatDate = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

const formatTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const WorkerAttendanceReportScreen = () => {
  const [limit, setLimit] = useState(10);
  const [selectedRecord, setSelectedRecord] = useState<WorkerAttendance | null>(null);
  const [status, setStatus] = useState<AttendanceStatusFilter>('All');
  const [draftStatus, setDraftStatus] =
    useState<AttendanceStatusFilter>(status);
  const [search, setSearch] = useState('');
  const [filterVisible, setFilterVisible] = useState(false);
  const {data, isLoading, isError, isFetching, refetch} =
    useGetMyAttendanceHistoryQuery({page: 1, limit});
  const report = data?.data;
  const records = report?.records ?? EMPTY_RECORDS;
  const visibleRecords = useMemo(() => {
    const term = search.trim().toLowerCase();
    return records.filter(record => {
      const recordStatus = record.punchOutAt ? 'Complete' : 'In progress';
      if (status !== 'All' && recordStatus !== status) return false;
      if (
        term &&
        !`${record.dateKey} ${formatDate(record.dateKey)} ${recordStatus}`
          .toLowerCase()
          .includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [records, search, status]);
  const clearFilters = () => {
    setStatus('All');
    setDraftStatus('All');
    setSearch('');
  };

  return (
    <Page
      listData={isLoading || isError ? [] : visibleRecords}
      isLoading={isLoading}
      isFetching={isFetching}
      isError={isError}
      errorMessage="Could not load your attendance report."
      emptyTitle={
        records.length ? 'No matching attendance records' : 'No attendance records yet'
      }
      emptyMessage={
        records.length
          ? 'Try another search or attendance status.'
          : 'Your completed punch-in and punch-out days will appear here.'
      }
      emptyAction={
        records.length && (status !== 'All' || search.trim()) ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={clearFilters}
            style={styles.clearFiltersButton}>
            <Text style={styles.clearFiltersText}>Clear filters</Text>
          </TouchableOpacity>
        ) : undefined
      }
      listKeyExtractor={record => record._id}
      renderListItem={({item: record, index}) => (
        <ListItemTouchableOpacity
          accessibilityLabel={`View attendance for ${formatDate(record.dateKey)}`}
          entranceIndex={index}
          onPress={() => setSelectedRecord(record)}>
          <Card style={styles.recordCard}>
            <View style={styles.header}>
              <View style={styles.recordDate}>
                <View style={styles.dateIcon}>
                  <Feather name="calendar" size={17} color={colors.primary} />
                </View>
                <View>
                  <Text style={styles.dateLabel}>ATTENDANCE DATE</Text>
                  <Text style={styles.heading}>{formatDate(record.dateKey)}</Text>
                </View>
              </View>
              <View style={[styles.badgeRow, record.punchOutAt ? styles.complete : styles.inProgress]}>
                <Feather
                  name={record.punchOutAt ? 'check-circle' : 'clock'}
                  size={12}
                  color={record.punchOutAt ? colors.success : '#A15C00'}
                />
                <Text style={[styles.badgeText, record.punchOutAt ? styles.completeText : styles.inProgressText]}>
                  {record.punchOutAt ? 'Complete' : 'In progress'}
                </Text>
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.timeValue}>
                <View style={styles.timeHeading}>
                  <Feather name="log-in" size={13} color={colors.primary} />
                  <Text style={styles.label}>Punch in</Text>
                </View>
                <Text style={styles.time}>{formatTime(record.punchInAt)}</Text>
              </View>
              <View style={styles.timeDivider} />
              <View style={styles.timeValue}>
                <View style={styles.timeHeading}>
                  <Feather name="log-out" size={13} color={colors.muted} />
                  <Text style={styles.label}>Punch out</Text>
                </View>
                <Text style={styles.time}>{formatTime(record.punchOutAt)}</Text>
              </View>
            </View>
            <View style={styles.itemFooter}>
              <Text style={styles.itemFooterText}>View full details</Text>
              <Feather name="chevron-right" size={16} color={colors.primary} />
            </View>
          </Card>
        </ListItemTouchableOpacity>
      )}
      onEndReached={() => {
        if (
          !isFetching &&
          report &&
          report.meta.total > report.records.length
        ) {
          setLimit(current => current + 10);
        }
      }}
      refreshControl={
        <RefreshControl
          refreshing={isFetching}
          onRefresh={() => {
            refetch();
          }}
          tintColor={colors.primary}
        />
      }>
      <PageTitle
        title="Attendance report"
        subtitle="Review your daily punch-in and punch-out records."
      />
      <SegmentedTabs
        active={status}
        tabs={[
          {value: 'All', label: 'All'},
          {value: 'In progress', label: 'Active'},
          {value: 'Complete', label: 'Complete'},
        ]}
        onChange={value => {
          setStatus(value as AttendanceStatusFilter);
          setDraftStatus(value as AttendanceStatusFilter);
        }}
      />
      <SearchFilterBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search attendance records"
        filterAccessibilityLabel={`Filter attendance records, currently ${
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
        title="Filter attendance"
        subtitle="Choose which attendance statuses to show"
        groups={[
          {
            key: 'status',
            title: 'Attendance status',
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
      <DetailsSheet
        visible={Boolean(selectedRecord)}
        setVisible={visible => !visible && setSelectedRecord(null)}
        title="Attendance details">
        {selectedRecord ? (
          <>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Date</Text>
              <Text style={styles.detailValue}>{formatDate(selectedRecord.dateKey)}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Punch in</Text>
              <Text style={styles.detailValue}>{formatTime(selectedRecord.punchInAt)}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Punch-in GPS</Text>
              <Text style={styles.detailValue}>
                {selectedRecord.punchInLatitude != null &&
                selectedRecord.punchInLongitude != null
                  ? `${selectedRecord.punchInLatitude.toFixed(6)}, ${selectedRecord.punchInLongitude.toFixed(6)}`
                  : '—'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Punch out</Text>
              <Text style={styles.detailValue}>{formatTime(selectedRecord.punchOutAt)}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Punch-out GPS</Text>
              <Text style={styles.detailValue}>
                {selectedRecord.punchOutLatitude != null &&
                selectedRecord.punchOutLongitude != null
                  ? `${selectedRecord.punchOutLatitude.toFixed(6)}, ${selectedRecord.punchOutLongitude.toFixed(6)}`
                  : '—'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Status</Text>
              <Text style={styles.detailValue}>
                {selectedRecord.punchOutAt ? 'Complete' : 'In progress'}
              </Text>
            </View>
            <View style={styles.selfies}>
              <View style={styles.selfieColumn}>
                <Text style={styles.label}>Punch-in selfie</Text>
                <RemoteImage source={{uri: selectedRecord.punchInSelfie}} style={styles.selfie} />
              </View>
              {selectedRecord.punchOutSelfie ? (
                <View style={styles.selfieColumn}>
                  <Text style={styles.label}>Punch-out selfie</Text>
                  <RemoteImage source={{uri: selectedRecord.punchOutSelfie}} style={styles.selfie} />
                </View>
              ) : null}
            </View>
          </>
        ) : null}
      </DetailsSheet>
    </Page>
  );
};

const styles = StyleSheet.create({
  activeFilters: {flexDirection: 'row', alignItems: 'center', gap: 8},
  activeFilterLabel: {fontSize: 12, fontWeight: '600', color: colors.muted},
  activeFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.paleBlue,
  },
  activeFilterText: {fontSize: 10, fontWeight: '800', color: colors.primaryDark},
  clearFiltersButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  clearFiltersText: {fontSize: 12, fontWeight: '800', color: colors.primaryDark},
  recordCard: {gap: 10, borderRadius: 12, paddingVertical: 12},
  recordDate: {flexDirection: 'row', alignItems: 'center', gap: 10},
  dateLabel: {fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: colors.muted, marginBottom: 2},
  dateIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.paleBlue,
  },
  heading: {fontSize: 14, fontWeight: '800', color: colors.ink},
  copy: {fontSize: 14, lineHeight: 20, color: colors.muted},
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    overflow: 'hidden',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: '700',
  },
  complete: {backgroundColor: '#E8F5EE', color: colors.success},
  inProgress: {backgroundColor: '#FFF4E5', color: '#A15C00'},
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  badgeText: {fontSize: 10, fontWeight: '800'},
  completeText: {color: colors.success},
  inProgressText: {color: '#A15C00'},
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.canvas,
    borderRadius: 10,
    marginTop: 2,
    padding: 10,
  },
  timeValue: {
    flex: 1,
    gap: 2,
  },
  timeHeading: {flexDirection: 'row', alignItems: 'center', gap: 6},
  timeDivider: {width: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  label: {fontSize: 12, fontWeight: '600', color: colors.muted},
  time: {fontSize: 14, fontWeight: '800', color: colors.ink},
  itemFooter: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  itemFooterText: {fontSize: 12, fontWeight: '700', color: colors.primary},
  emptyCard: {alignItems: 'flex-start', gap: 10, borderRadius: 12},
  emptyIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: {flex: 1, fontSize: 12, color: colors.muted},
  detailValue: {flex: 1, textAlign: 'right', fontSize: 14, color: colors.ink, fontWeight: '600'},
  selfies: {flexDirection: 'row', gap: 10},
  selfieColumn: {flex: 1, gap: 6},
  selfie: {width: '100%', height: 150, borderRadius: 10, backgroundColor: colors.canvas},
});

export default WorkerAttendanceReportScreen;
