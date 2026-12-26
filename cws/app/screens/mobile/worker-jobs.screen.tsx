import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  PermissionsAndroid,
  Platform,

  RefreshControl,
  ScrollView,
  StyleSheet,


} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import dayjs, { type Dayjs } from 'dayjs';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { Camera, CameraType } from 'react-native-camera-kit';
import {
  PERMISSIONS,
  RESULTS,
  request as requestPermission,
} from 'react-native-permissions';
import Feather from 'react-native-vector-icons/Feather';
import Geolocation from '@react-native-community/geolocation';

const getWorkStartLocation = async () => {
  if (Platform.OS === 'android') {
    const permission = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error('Allow precise location permission to start work.');
    }
  } else {
    const permission = await requestPermission(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE);
    if (permission !== RESULTS.GRANTED) {
      throw new Error('Allow location access to start work.');
    }
  }
  return new Promise<{latitude: number; longitude: number}>((resolve, reject) => {
    Geolocation.getCurrentPosition(
      ({coords}) => resolve({latitude: coords.latitude, longitude: coords.longitude}),
      () => reject(new Error('Could not get your current location. Try again outdoors.')),
      {enableHighAccuracy: true, maximumAge: 0, timeout: 15_000},
    );
  });
};
import RemoteImage from '../../components/mobile/RemoteImage';
import {
  ActionButton,
  Card,
  colors,
  DetailsSheet,
  FormFieldError,
  FilterBottomSheet,
  IconActionButton,
  InfoMessage,
  ListItemTouchableOpacity,
  Page,
  SearchFilterBar,
  SegmentedTabs,
  TextField,
} from '../../components/mobile/ui';
import {
  useGetAssignedBookingsQuery,
  useGetMyAttendanceQuery,
  usePerformWorkActionMutation,
  useVerifyAssignedVehicleQrMutation,
  useReportAssignedCustomerNoShowMutation,
  useUpdateCleaningProgressMutation,
  useUpdateAssignedBookingEtaMutation,
  useRequestLeaveMutation,
} from '../../store/worker.api';
import {useGetMyCompanyFeaturesQuery} from '../../store/company.api';
import {
  describeImageAsset,
  imageDataUrl,
  MAX_IMAGE_UPLOAD_DATA_URL_LENGTH,
  MAX_IMAGE_UPLOAD_SIZE_BYTES,
  photoPickerOptions,
} from '../../utils/mobile-image';
import { Booking } from '../../store/types';
import {
  canPerformBookingWorkAction,
  canPerformWorkAction,
  isBookingWorkDate,
  shouldShowStartWorkAction,
  type WorkAction,
} from '../../store/worker-workflow';
import {useReducedMotion} from '../../components/mobile/motion';

const errorMessage = (error: unknown) => {
  const value = error as { data?: { message?: string }; message?: string };
  return value.data?.message || value.message || 'Unable to update this job.';
};

const SHEET_DISMISS_DELAY_MS = 350;
const statusOptions = [
  { label: 'All jobs', value: 'All' },
  { label: 'Pending', value: 'Pending' },
  { label: 'Confirmed', value: 'Confirmed' },
  { label: 'In progress', value: 'InProgress' },
  { label: 'Completed', value: 'Completed' },
  { label: 'Cancelled', value: 'Cancelled' },
];

const statusLabel = (value: string) =>
  statusOptions.find(option => option.value === value)?.label ?? value;

type TVehicleInspectionAnswer = 'Yes' | 'No';
type TVehicleInspection = NonNullable<Booking['vehicleInspection']>;
type TVehicleInspectionKey = keyof Omit<TVehicleInspection, 'notes'>;
type TVehicleInspectionDraft = {
  [K in TVehicleInspectionKey]: TVehicleInspectionAnswer | '';
} & {notes: string};
type TCompleteVehicleInspectionDraft = Omit<
  TVehicleInspectionDraft,
  keyof Omit<TVehicleInspection, 'notes'>
> &
  Omit<TVehicleInspection, 'notes'>;

const inspectionQuestions: Array<
  [keyof Omit<TVehicleInspection, 'notes'>, string]
> = [
  ['vehicleCategoryMatches', 'Vehicle category matches the registered vehicle'],
  ['heavyDirt', 'Heavy dirt requiring special cleaning'],
  ['petHairOrStains', 'Pet hair or stains present'],
  ['preExistingDamage', 'Pre-existing damage observed'],
  ['serviceApplicable', 'Selected service is suitable for this vehicle'],
  ['waterAvailable', 'Water is available at the location'],
  ['electricityAvailable', 'Electricity is available at the location'],
  ['additionalServiceRequested', 'Customer requested additional service'],
];

const inspectionNeedsNotes = (inspection: TVehicleInspectionDraft) =>
  inspection.vehicleCategoryMatches === 'No' ||
  inspection.heavyDirt === 'Yes' ||
  inspection.petHairOrStains === 'Yes' ||
  inspection.preExistingDamage === 'Yes' ||
  inspection.serviceApplicable === 'No' ||
  inspection.waterAvailable === 'No' ||
  inspection.electricityAvailable === 'No' ||
  inspection.additionalServiceRequested === 'Yes';

const isCompleteInspection = (
  inspection: TVehicleInspectionDraft,
): inspection is TCompleteVehicleInspectionDraft =>
  inspectionQuestions.every(
    ([key]) => inspection[key] === 'Yes' || inspection[key] === 'No',
  );

const getInspectionDraft = (
  inspection?: TVehicleInspection,
): TVehicleInspectionDraft => ({
  vehicleCategoryMatches: inspection?.vehicleCategoryMatches || '',
  heavyDirt: inspection?.heavyDirt || '',
  petHairOrStains: inspection?.petHairOrStains || '',
  preExistingDamage: inspection?.preExistingDamage || '',
  serviceApplicable: inspection?.serviceApplicable || '',
  waterAvailable: inspection?.waterAvailable || '',
  electricityAvailable: inspection?.electricityAvailable || '',
  additionalServiceRequested: inspection?.additionalServiceRequested || '',
  notes: inspection?.notes || '',
});

const noShowGraceElapsed = (booking: Booking, now: number) => {
  const bookingDate = booking.bookingDate.slice(0, 10);
  const todayInIndia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(now));
  if (bookingDate !== todayInIndia) return false;
  const scheduledAt = Date.parse(
    `${bookingDate}T${booking.bookingTime}:00+05:30`,
  );
  return Number.isFinite(scheduledAt) && now >= scheduledAt + 15 * 60_000;
};

const WorkerJobsScreen = () => {
  const [status, setStatus] = useState('All');
  const [draftStatus, setDraftStatus] = useState(status);
  const [filterVisible, setFilterVisible] = useState(false);
  const [page, setPage] = useState(1);
  const [jobs, setJobs] = useState<Booking[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [actionError, setActionError] = useState('');
  const [scanBooking, setScanBooking] = useState<Booking | null>(null);
  const [month, setMonth] = useState<Dayjs>(() => dayjs().startOf('month'));
  const [selectedDay, setSelectedDay] = useState<Dayjs>(() =>
    dayjs(),
  );
  const monthDays = useMemo(
    () =>
      Array.from(
        { length: month.add(1, 'month').diff(month, 'day') },
        (_, index) => month.add(index, 'day'),
      ),
    [month],
  );
  const calendarDays = useMemo(() => {
    const cells: Array<Dayjs | null> = [
      ...Array.from({ length: month.day() }, () => null),
      ...monthDays,
    ];
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [month, monthDays]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, month, status]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const {
    currentData: data,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useGetAssignedBookingsQuery(
    {
      page,
      limit: 100,
      from: month.format('YYYY-MM-DD'),
      toExclusive: month.add(1, 'month').format('YYYY-MM-DD'),
      status,
      search: debouncedSearch,
    },
    {
      refetchOnMountOrArgChange: true,
    },
  );
  const {
    data: attendanceResponse,
    isLoading: attendanceLoading,
    isFetching: attendanceFetching,
    isError: attendanceError,
  } = useGetMyAttendanceQuery();
  const [performAction, mutation] = usePerformWorkActionMutation();
  const [verifyVehicleQr, qrMutation] = useVerifyAssignedVehicleQrMutation();
  const companyFeaturesQuery = useGetMyCompanyFeaturesQuery();
  const requireCarScan =
    companyFeaturesQuery.data?.data.features.workerCarScan !== false &&
    companyFeaturesQuery.data?.data.features.customerCarQr !== false;
  const [reportCustomerNoShow, noShowMutation] =
    useReportAssignedCustomerNoShowMutation();
  const [updateProgress, progressMutation] =
    useUpdateCleaningProgressMutation();
  const [updateBookingEta, etaMutation] =
    useUpdateAssignedBookingEtaMutation();
  const scanHandled = useRef(false);
  useEffect(() => {
    const next = data?.data ?? [];
    setJobs(previous =>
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
  const pendingCount = jobs.filter(job =>
    ['Pending', 'Confirmed'].includes(job.status),
  ).length;
  const completedCount = jobs.filter(job => job.status === 'Completed').length;
  const cancelledCount = jobs.filter(job => job.status === 'Cancelled').length;
  const visibleJobs = useMemo(() => {
    const term = debouncedSearch.toLowerCase();
    return jobs.filter(job => {
      if (
        status !== 'All' &&
        job.status.toLowerCase() !== status.toLowerCase()
      ) {
        return false;
      }
      if (!term) return true;

      const car =
        typeof job.carId === 'string'
          ? job.carId
          : [job.carId.registrationNumber, job.carId.make, job.carId.model]
              .filter(Boolean)
              .join(' ');
      const location = [label(job.societyId), label(job.flatId)].join(' ');
      const searchableText = [
        car,
        job.serviceNameSnapshot,
        job.status,
        job.bookingTime,
        location,
      ]
        .join(' ')
        .toLowerCase();

      return searchableText.includes(term);
    });
  }, [jobs, debouncedSearch, status]);
  const jobsByDay = useMemo(() => {
    const counts = new Map<string, number>();
    visibleJobs.forEach(job => {
      const dayKey = dayjs(job.bookingDate).format('YYYY-MM-DD');
      counts.set(dayKey, (counts.get(dayKey) ?? 0) + 1);
    });
    return counts;
  }, [visibleJobs]);
  const selectedDayJobs = useMemo(
    () =>
      visibleJobs.filter(
        job =>
          dayjs(job.bookingDate).format('YYYY-MM-DD') ===
          selectedDay.format('YYYY-MM-DD'),
      ),
    [visibleJobs, selectedDay],
  );
  const sortedSelectedDayJobs = useMemo(
    () =>
      [...selectedDayJobs].sort((left, right) => {
        const byDate = left.bookingDate.localeCompare(right.bookingDate);
        return byDate || left.bookingTime.localeCompare(right.bookingTime);
      }),
    [selectedDayJobs],
  );
  const goToToday = () => {
    const today = dayjs();
    setMonth(today.startOf('month'));
    setSelectedDay(today);
  };

  const runAction = async (
    booking: Booking,
    action: WorkAction,
    cashReceived?: boolean,
    completionOtp?: string,
  ) => {
    setActionError('');
    if (!canPerformBookingWorkAction(booking, action, now)) {
      setActionError(
        action === 'start'
          ? 'Work can only start on the booking date.'
          : 'Work actions are only allowed on the booking date.',
      );
      return;
    }
    try {
      let location: {latitude?: number; longitude?: number} = {};
      if (action === 'start') {
        location = await getWorkStartLocation();
      }
      await performAction({
        bookingId: booking._id,
        action,
        ...(cashReceived === undefined ? {} : { cashReceived }),
        ...(completionOtp ? {completionOtp} : {}),
        ...location,
      }).unwrap();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };
  const beginVehicleScan = async (booking: Booking) => {
    setActionError('');
    try {
      const permission =
        Platform.OS === 'ios'
          ? PERMISSIONS.IOS.CAMERA
          : PERMISSIONS.ANDROID.CAMERA;
      const result = await requestPermission(permission);
      if (result !== RESULTS.GRANTED) {
        Alert.alert(
          'Camera permission required',
          'Allow camera access in your device settings to scan the car QR code.',
        );
        return;
      }
      scanHandled.current = false;
      setScanBooking(booking);
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };
  const handleVehicleQrRead = async (event: {
    nativeEvent: { codeStringValue: string };
  }) => {
    const qrToken = event.nativeEvent.codeStringValue.trim();
    if (!scanBooking || !qrToken || scanHandled.current) return;
    scanHandled.current = true;
    const bookingId = scanBooking._id;
    setScanBooking(null);
    try {
      await verifyVehicleQr({ bookingId, qrToken }).unwrap();
      Alert.alert(
        'Vehicle verified',
        'You can now start this assigned wash.',
      );
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };
  const reportNoShow = async (booking: Booking) => {
    Alert.alert(
      'Report customer unavailable',
      'This report will be sent for administrator review. No fee is applied automatically.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Report',
          style: 'destructive',
          onPress: async () => {
            setActionError('');
            try {
              await reportCustomerNoShow(booking._id).unwrap();
              await refetch();
            } catch (error) {
              setActionError(errorMessage(error));
            }
          },
        },
      ],
    );
  };
  const shareBookingEta = async (booking: Booking, etaMinutes: number) => {
    try {
      await updateBookingEta({bookingId: booking._id, etaMinutes}).unwrap();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };
  const saveProgress = async (
    bookingId: string,
    progress: {
      beforePhoto?: string;
      afterPhoto?: string;
      cleaningChecklist?: NonNullable<Booking['cleaningChecklist']>;
      vehicleInspection?: TVehicleInspection;
      workerNotes?: string;
    },
  ) => {
    try {
      setActionError('');
      await updateProgress({ bookingId, progress }).unwrap();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };
  return (
    <Page
      listData={
        isLoading || (isFetching && !data) || isError
          ? []
          : sortedSelectedDayJobs
      }
      isLoading={isLoading || (isFetching && !data)}
      isFetching={isFetching}
      onEndReached={() => {
        const totalPages = data?.meta?.totalPage ?? 1;
        if (!isFetching && page < totalPages) {
          setPage(current => current + 1);
        }
      }}
      isError={isError}
      errorMessage="Could not load assigned jobs. Please refresh."
      emptyTitle={
        jobs.length === 0 ? 'No jobs this month' : 'No matching jobs'
      }
      emptyMessage={
        jobs.length === 0
          ? 'Assigned washes will appear here.'
          : 'Try changing your search or selected booking status.'
      }
      emptyAction={
        jobs.length > 0 ? (
          <ActionButton
            title="Clear search and filters"
            onPress={() => {
              setSearch('');
              setStatus('All');
              setDraftStatus('All');
            }}
          />
        ) : undefined
      }
      listKeyExtractor={job => job._id}
      renderListItem={({ item: job, index }) => (
        <JobCard
          job={job}
          entranceIndex={index}
          requireCarScan={requireCarScan}
          disabled={mutation.isLoading}
          qrDisabled={qrMutation.isLoading}
          onScanVehicle={() => beginVehicleScan(job)}
          onReportNoShow={() => reportNoShow(job)}
          noShowDisabled={noShowMutation.isLoading}
          etaDisabled={etaMutation.isLoading}
          onUpdateEta={minutes => shareBookingEta(job, minutes)}
          now={now}
          onAction={(action, cashReceived, completionOtp) => {
            if (action === 'start') {
              if (attendanceLoading || attendanceFetching) {
                Alert.alert(
                  'Checking punch-in status',
                  'Please wait a moment, then try starting the task again.',
                );
                return;
              }
              if (attendanceError) {
                Alert.alert(
                  'Attendance unavailable',
                  'Your punch-in status could not be checked. Please try again.',
                );
                return;
              }
              if (!canPerformWorkAction(attendanceResponse?.data, 'start')) {
                Alert.alert(
                  'Punch-in required',
                  'Please punch in from My Attendance before starting this task.',
                );
                return;
              }
            }
            runAction(job, action, cashReceived, completionOtp);
          }}
          onProgress={progress => saveProgress(job._id, progress)}
          progressDisabled={progressMutation.isLoading}
          actionError={actionError}
          onClose={() => setActionError('')}
        />
      )}
      refreshControl={
        <RefreshControl
          refreshing={isFetching}
          onRefresh={() => {
            refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <SegmentedTabs
        active={status}
        tabs={[
          {value: 'All', label: 'All'},
          {value: 'Pending', label: 'Pending'},
          {value: 'InProgress', label: 'Active'},
          {value: 'Completed', label: 'Done'},
        ]}
        onChange={value => {
          setStatus(value);
          setDraftStatus(value);
        }}
      />
      <Card style={styles.calendarCard}>
        <View style={styles.monthNavigation}>
          <View style={styles.monthHeading}>
            <Text style={styles.monthEyebrow}>WORK CALENDAR</Text>
            <Text style={styles.monthLabel}>{month.format('MMMM YYYY')}</Text>
          </View>
          <View style={styles.monthControls}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => {
                const previous = month.subtract(1, 'month');
                setMonth(previous);
                setSelectedDay(previous);
              }}
              style={styles.monthArrow}>
              <Feather name="chevron-left" size={19} color={colors.ink} />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Go to today"
              onPress={goToToday}
              style={styles.todayButton}>
              <Text style={styles.todayButtonText}>Today</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => {
                const next = month.add(1, 'month');
                setMonth(next);
                setSelectedDay(next);
              }}
              style={styles.monthArrow}>
              <Feather name="chevron-right" size={19} color={colors.ink} />
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.stats}>
          <ScheduleStat
            title="Assigned"
            value={isLoading ? '—' : jobs.length}
            icon="briefcase"
          />
          <ScheduleStat
            title="Pending"
            value={isLoading ? '—' : pendingCount}
            icon="clock"
          />
          <ScheduleStat
            title="Done"
            value={isLoading ? '—' : completedCount}
            icon="check-circle"
          />
          <ScheduleStat
            title="Cancelled"
            value={isLoading ? '—' : cancelledCount}
            icon="slash"
          />
        </View>
        <View style={styles.calendarSurface}>
          <View style={styles.weekdays}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(weekday => (
              <Text key={weekday} style={styles.weekday}>
                {weekday}
              </Text>
            ))}
          </View>
          <View
            style={styles.calendarGrid}
            accessibilityLabel={`${month.format('MMMM YYYY')} booking calendar`}>
            {calendarDays.map((day, index) => {
              if (!day) {
                return (
                  <View
                    key={`empty-${index}`}
                    style={[styles.calendarDay, styles.calendarDayEmpty]}
                    accessible={false}
                  />
                );
              }
              const dayKey = day.format('YYYY-MM-DD');
              const count = jobsByDay.get(dayKey) ?? 0;
              const selected = day.isSame(selectedDay, 'day');
              const isToday = day.isSame(dayjs(), 'day');

              return (
                <TouchableOpacity
                  key={dayKey}
                  accessibilityRole="button"
                  accessibilityLabel={`${isToday ? 'Today, ' : ''}${day.format(
                    'dddd, D MMMM',
                  )}, ${count} ${count === 1 ? 'job' : 'jobs'}`}
                  accessibilityState={{selected}}
                  onPress={() => setSelectedDay(day)}
                  style={[
                    styles.calendarDay,
                    isToday && styles.today,
                    selected && styles.daySelected,
                  ]}>
                  <Text
                    style={[
                      styles.dayNumber,
                      selected && styles.dayTextSelected,
                    ]}>
                    {day.format('D')}
                  </Text>
                  {count > 0 ? (
                    <Text
                      style={[
                        styles.dayCount,
                        selected && styles.dayCountSelected,
                      ]}>
                      {count > 99 ? '99+' : count}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Card>
      <SearchFilterBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search assigned jobs"
        filterAccessibilityLabel={`Filter assignments, currently ${statusLabel(
          status,
        )}`}
        hasActiveFilters={status !== 'All'}
        onFilterPress={() => {
          setDraftStatus(status);
          setFilterVisible(true);
        }}
      />
      <View style={styles.activeFilters}>
        <Text style={styles.activeFilterLabel}>Showing</Text>
        <View style={styles.activeFilterChip}>
          <Text style={styles.activeFilterText}>{statusLabel(status)}</Text>
        </View>
        {search.trim() ? (
          <Text style={styles.searchHint} numberOfLines={1}>
            Search: “{search.trim()}”
          </Text>
        ) : null}
      </View>
      <FilterBottomSheet
        visible={filterVisible}
        setVisible={setFilterVisible}
        title="Filter assignments"
        subtitle="Choose which booking statuses to show"
        groups={[
          {
            key: 'status',
            title: 'Booking status',
            value: draftStatus,
            defaultValue: 'All',
            options: statusOptions,
            onChange: setDraftStatus,
          },
        ]}
        onApply={() => setStatus(draftStatus)}
        onReset={() => setStatus('All')}
      />
      <DetailsSheet
        visible={Boolean(scanBooking)}
        setVisible={visible => !visible && setScanBooking(null)}
        title="Scan car QR code">
        <Text style={styles.copy}>
          Ask the customer to show the QR code for the car assigned to this wash.
        </Text>
        <Camera
          style={styles.qrScanner}
          cameraType={CameraType.Back}
          scanBarcode
          showFrame
          allowedBarcodeTypes={['qr']}
          onReadCode={handleVehicleQrRead}
        />
        <ActionButton
          title="Cancel scan"
          variant="secondary"
          onPress={() => setScanBooking(null)}
        />
      </DetailsSheet>
      {actionError ? <InfoMessage text={actionError} variant="error" /> : null}
      {(
        <View style={styles.dayHeading}>
          <View style={styles.dayHeadingIcon}>
            <Feather name="calendar" size={17} color={colors.primary} />
          </View>
          <View style={styles.dayHeadingCopy}>
            <Text style={styles.dayEyebrow}>SELECTED DATE</Text>
            <Text style={styles.dayTitle}>
              {selectedDay.format('dddd, D MMMM')}
            </Text>
          </View>
          <View style={styles.dayCountBadge}>
            <Text style={styles.dayCountValue}>
              {selectedDayJobs.length}{' '}
              {selectedDayJobs.length === 1 ? 'job' : 'jobs'}
            </Text>
          </View>
        </View>
      )}
    </Page>
  );
};

const ScheduleStat = ({
  title,
  value,
  icon,
}: {
  title: string;
  value: number | string;
  icon: React.ComponentProps<typeof Feather>['name'];
}) => (
  <View style={styles.stat}>
    <View style={styles.statTop}>
      <Feather name={icon} size={12} color={colors.primary} />
      <Text style={styles.statNumber}>{value}</Text>
    </View>
    <Text style={styles.statLabel}>{title}</Text>
  </View>
);

const JobCard = ({
  job,
  entranceIndex,
  requireCarScan,
  disabled,
  qrDisabled,
  onScanVehicle,
  onReportNoShow,
  noShowDisabled,
  etaDisabled,
  onUpdateEta,
  now,
  onAction,
  onProgress,
  progressDisabled,
  actionError,
  onClose,
}: {
  job: Booking;
  entranceIndex: number;
  requireCarScan: boolean;
  disabled: boolean;
  qrDisabled: boolean;
  onScanVehicle: () => void;
  onReportNoShow: () => void;
  noShowDisabled: boolean;
  etaDisabled: boolean;
  onUpdateEta: (minutes: number) => void;
  now: number;
  onAction: (
    action: WorkAction,
    cashReceived?: boolean,
    completionOtp?: string,
  ) => void;
  onProgress: (progress: {
    beforePhoto?: string;
    afterPhoto?: string;
    cleaningChecklist?: NonNullable<Booking['cleaningChecklist']>;
    vehicleInspection?: TVehicleInspection;
    workerNotes?: string;
  }) => void;
  progressDisabled: boolean;
  actionError: string;
  onClose: () => void;
}) => {
  console.log('job', job);
  const reduceMotion = useReducedMotion();
  const [notes, setNotes] = useState(job.workerNotes || '');
  const [inspectionDraft, setInspectionDraft] = useState<TVehicleInspectionDraft>(
    () => getInspectionDraft(job.vehicleInspection),
  );
  const [photoError, setPhotoError] = useState('');
  const [etaMinutes, setEtaMinutes] = useState('');
  const [etaError, setEtaError] = useState('');
  const [inspectionErrors, setInspectionErrors] = useState<
    Partial<Record<TVehicleInspectionKey, string>>
  >({});
  const [inspectionNotesError, setInspectionNotesError] = useState('');
  const [photoPreviews, setPhotoPreviews] = useState<{
    beforePhoto?: string;
    afterPhoto?: string;
  }>({});
  const photoPickerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const [detailTab, setDetailTab] = useState<
    'overview' | 'customer' | 'photos' | 'progress'
  >('overview');
  const [pauseReason, setPauseReason] = useState('');
  const [pauseError, setPauseError] = useState('');
  const [requestLeave, pauseRequestMutation] = useRequestLeaveMutation();
  const [progressStep, setProgressStep] = useState<
    'prepare' | 'work' | 'timeline'
  >('prepare');
  const [completionModalVisible, setCompletionModalVisible] = useState(false);
  const [completionOtp, setCompletionOtp] = useState('');
  const [completionOtpError, setCompletionOtpError] = useState('');
  const [cashReceivedChoice, setCashReceivedChoice] = useState<boolean | null>(
    null,
  );
  const [cashReceivedError, setCashReceivedError] = useState('');
  useEffect(
    () => () => {
      if (photoPickerTimer.current) clearTimeout(photoPickerTimer.current);
    },
    [],
  );
  useEffect(() => {
    setInspectionDraft(getInspectionDraft(job.vehicleInspection));
  }, [job.vehicleInspectionCompletedForWorker, job.vehicleInspection]);
  const submitPauseRequest = async () => {
    setPauseError('');
    if (!pauseReason.trim()) {
      setPauseError('Enter why this task needs to be paused.');
      return;
    }
    try {
      if (workStatus === 'Working') {
        await onAction('stop');
      }
      await requestLeave({
        startDate: String(job.bookingDate).slice(0, 10),
        endDate: String(job.bookingDate).slice(0, 10),
        leaveType: 'Unpaid',
        halfDay: false,
        reason: pauseReason.trim(),
        requestType: 'TaskPause',
        bookingId: job._id,
      }).unwrap();
      setPauseReason('');
      Alert.alert(
        'Pause request sent',
        'Admin can reassign this task or reschedule the customer booking.',
      );
    } catch (error) {
      setPauseError(
        error instanceof Error
          ? error.message
          : 'Pause request could not be submitted.',
      );
    }
  };
  const workStatus = job.workStatus || 'NotStarted';
  const isFinal = job.status === 'Completed' || job.status === 'Cancelled';
  useEffect(() => {
    if (isFinal || workStatus === 'Completed') {
      setProgressStep('timeline');
    }
  }, [isFinal, workStatus]);
  const statusBadgeTone =
    job.status === 'Cancelled'
      ? styles.jobStatusBadgeCancelled
      : workStatus === 'Completed'
      ? styles.jobStatusBadgeComplete
      : workStatus === 'Working'
      ? styles.jobStatusBadgeWorking
      : workStatus === 'Paused'
      ? styles.jobStatusBadgePaused
      : styles.jobStatusBadgeWaiting;
  const statusTextTone =
    job.status === 'Cancelled'
      ? styles.jobStatusTextCancelled
      : workStatus === 'Completed'
      ? styles.jobStatusTextComplete
      : workStatus === 'Working'
      ? styles.jobStatusTextWorking
      : workStatus === 'Paused'
      ? styles.jobStatusTextPaused
      : styles.jobStatusTextWaiting;
  const car =
    typeof job.carId === 'string'
      ? job.carId
      : `${job.carId.registrationNumber || ''} ${job.carId.make || ''} ${
          job.carId.model || ''
        }`.trim();
  const carDetails = typeof job.carId === 'string' ? null : job.carId;
  const societyDetails =
    typeof job.societyId === 'string' ? null : job.societyId;
  const flatDetails =
    typeof job.flatId === 'string' ? null : job.flatId;
  const populatedCustomer =
    typeof job.customerId === 'string' ? null : job.customerId;
  const customer = populatedCustomer
    ? populatedCustomer
    : carDetails
      ? {
          name: carDetails.ownerName,
          phone: carDetails.ownerPhone,
          email: carDetails.ownerEmail,
          address:
            [
              societyDetails?.name,
              societyDetails?.city,
              flatDetails?.block,
              flatDetails?.flatNumber,
            ].filter(Boolean).join(', ') || undefined,
          imageUrl: carDetails.imageUrl,
        }
      : null;
  const location = [label(job.societyId), label(job.flatId)]
    .filter(Boolean)
    .join(' · ');
  const mapDestination =
    typeof societyDetails?.latitude === 'number' &&
    typeof societyDetails.longitude === 'number'
      ? `${societyDetails.latitude},${societyDetails.longitude}`
      : [
          societyDetails?.name,
          societyDetails?.address,
          societyDetails?.city,
          societyDetails?.state,
          societyDetails?.pincode,
          `Flat ${flatDetails?.flatNumber || flatDetails?.name || ''}`,
        ]
          .filter(Boolean)
          .join(', ');
  const openExternalUrl = (url: string) => {
    Linking.openURL(url).catch(() =>
      Alert.alert('Could not open link', 'Check that a maps or phone app is available.'),
    );
  };
  const startAllowed = canPerformBookingWorkAction(job, 'start', now);
  const otherActionsAllowed = canPerformBookingWorkAction(job, 'stop', now);
  const activeStartedAt = job.currentWorkStartedAt
    ? new Date(job.currentWorkStartedAt).getTime()
    : Number.NaN;
  const activeSeconds =
    workStatus === 'Working' && !Number.isNaN(activeStartedAt)
      ? Math.max(0, Math.floor((now - activeStartedAt) / 1000))
      : 0;
  const elapsedSeconds = (job.totalWorkingSeconds ?? 0) + activeSeconds;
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
  const formatDuration = (seconds = 0) => {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const remaining = safeSeconds % 60;
    return [hours, minutes, remaining]
      .map(value => String(value).padStart(2, '0'))
      .join(':');
  };
  const isBookingDateToday = isBookingWorkDate(job, now);
  const checklist = job.cleaningChecklist || {
    exteriorWash: false,
    interiorCleaning: false,
    dashboard: false,
    tyreDressing: false,
    vacuumCleaning: false,
  };
  const checklistItems = [
    ['exteriorWash', 'Exterior wash'],
    ['interiorCleaning', 'Interior cleaning'],
    ['dashboard', 'Dashboard'],
    ['tyreDressing', 'Tyre dressing'],
    ['vacuumCleaning', 'Vacuum cleaning'],
  ] as const;
  const canComplete =
    Boolean(job.afterPhoto) && Object.values(checklist).every(Boolean);
  const inspectionComplete = isCompleteInspection(inspectionDraft);
  const inspectionNotesRequired = inspectionNeedsNotes(inspectionDraft);
  const saveInspection = () => {
    const errors: Partial<Record<TVehicleInspectionKey, string>> = {};
    inspectionQuestions.forEach(([key]) => {
      if (inspectionDraft[key] !== 'Yes' && inspectionDraft[key] !== 'No') {
        errors[key] = 'Choose Yes or No.';
      }
    });
    const notesError =
      inspectionNotesRequired && !inspectionDraft.notes.trim()
        ? 'Add notes for the flagged inspection condition.'
        : '';
    setInspectionErrors(errors);
    setInspectionNotesError(notesError);
    if (Object.keys(errors).length || notesError || !inspectionComplete) return;
    onProgress({vehicleInspection: inspectionDraft});
  };
  const removePhoto = (kind: 'beforePhoto' | 'afterPhoto') => {
    if (job[kind]) onProgress({ [kind]: '' });
    setPhotoPreviews(current => ({ ...current, [kind]: undefined }));
    setPhotoError('');
  };
  const completeWork = () => {
    setCompletionOtp('');
    setCompletionOtpError('');
    setCashReceivedChoice(null);
    setCashReceivedError('');
    setCompletionModalVisible(true);
  };
  const closeCompletionModal = () => {
    setCompletionModalVisible(false);
    setCompletionOtp('');
    setCompletionOtpError('');
    setCashReceivedChoice(null);
    setCashReceivedError('');
  };
  const closeJobDetails = () => {
    setTimelineExpanded(false);
    setDetailTab('overview');
    setProgressStep('prepare');
    setNotes('');
    setInspectionDraft(getInspectionDraft(job.vehicleInspection));
    setInspectionErrors({});
    setInspectionNotesError('');
    setPhotoError('');
    setEtaMinutes('');
    setEtaError('');
    closeCompletionModal();
    onClose();
  };
  const openJobDetails = () => {
    setDetailTab('overview');
    setProgressStep('prepare');
    setNotes(job.workerNotes || '');
    setInspectionDraft(getInspectionDraft(job.vehicleInspection));
    setInspectionErrors({});
    setInspectionNotesError('');
    setPhotoError('');
    setEtaMinutes('');
    setEtaError('');
    setTimelineExpanded(true);
  };
  const submitEta = () => {
    if (!/^\d{1,3}$/.test(etaMinutes) || Number(etaMinutes) < 1 || Number(etaMinutes) > 360) {
      setEtaError('Enter an arrival time between 1 and 360 minutes.');
      return;
    }
    setEtaError('');
    onUpdateEta(Number(etaMinutes));
    setEtaMinutes('');
  };

  const capturePhoto = async (
    kind: 'beforePhoto' | 'afterPhoto',
    source: 'camera' | 'library',
  ) => {
    setPhotoError('');
    try {
      if (source === 'camera' && Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          setPhotoError(
            'Camera permission is required to add cleaning photos.',
          );
          return;
        }
      }
      const options = photoPickerOptions(0.5, 960);
      const result =
        source === 'camera'
          ? await launchCamera({
              ...options,
              cameraType: 'back',
              saveToPhotos: false,
            })
          : await launchImageLibrary(options);
      if (result.didCancel) return;
      if (result.errorCode || result.errorMessage) {
        setPhotoError(
          `Photo picker error (${result.errorCode || 'unknown'}): ${
            result.errorMessage || 'No additional details were returned.'
          }`,
        );
        return;
      }
      const asset = result.assets?.[0];
      if (!asset) {
        setPhotoError(describeImageAsset());
        return;
      }
      const photo = imageDataUrl(asset);
      if (
        (asset.fileSize !== undefined &&
          asset.fileSize > MAX_IMAGE_UPLOAD_SIZE_BYTES) ||
        photo.length > MAX_IMAGE_UPLOAD_DATA_URL_LENGTH
      ) {
        setPhotoError('Photo must be 5 MB or smaller.');
        return;
      }
      if (asset.uri) {
        setPhotoPreviews(current => ({ ...current, [kind]: asset.uri }));
      }
      onProgress({ [kind]: photo });
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : 'Camera could not be opened.',
      );
    }
  };

  const choosePhoto = (kind: 'beforePhoto' | 'afterPhoto') => {
    const captureAfterSheetCloses = (source: 'camera' | 'library') => {
      setTimelineExpanded(false);
      photoPickerTimer.current = setTimeout(() => {
        photoPickerTimer.current = null;
        capturePhoto(kind, source).finally(() => {
          setTimelineExpanded(true);
        });
      }, SHEET_DISMISS_DELAY_MS);
    };

    Alert.alert(
      'Cleaning photo',
      'Take a photo or choose one from your gallery.',
      [
        {
          text: 'Take photo',
          onPress: () => captureAfterSheetCloses('camera'),
        },
        {
          text: 'Choose from gallery',
          onPress: () => captureAfterSheetCloses('library'),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  return (
    <Card style={styles.jobCard}>
      <ListItemTouchableOpacity
        accessibilityLabel={`View ${job.serviceNameSnapshot || 'job'} details`}
        entranceIndex={entranceIndex}
        onPress={() => setTimelineExpanded(true)}
        style={styles.jobSummary}
      >
        <View style={styles.jobCardHeader}>
          <View style={styles.jobServiceIcon}>
            <Feather name="droplet" size={18} color={colors.primary} />
          </View>
          <View style={styles.jobServiceCopy}>
            <Text style={styles.jobServiceTitle} numberOfLines={2}>
              {job.serviceNameSnapshot || 'Car wash'}
            </Text>
            <Text style={styles.jobReference} numberOfLines={1}>
              {car || 'Car details unavailable'}
            </Text>
          </View>
          <View style={[styles.jobStatusBadge, statusBadgeTone]}>
            <Text
              style={[styles.jobStatusText, statusTextTone]}
              numberOfLines={1}
            >
              {job.status}
            </Text>
          </View>
        </View>
        <View style={styles.jobMetaRow}>
          <View style={styles.jobMetaIcon}>
            <Feather name="calendar" size={14} color={colors.primary} />
          </View>
          <View style={styles.jobMetaCopy}>
            <Text style={styles.jobMetaLabel}>SCHEDULED</Text>
            <Text style={styles.jobMetaValue} numberOfLines={1}>
              {new Date(job.bookingDate).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}{' '}
              · {job.bookingTime}
            </Text>
          </View>
        </View>
        <View style={styles.jobMetaRow}>
          <View style={styles.jobMetaIcon}>
            <Feather name="map-pin" size={14} color={colors.primary} />
          </View>
          <View style={styles.jobMetaCopy}>
            <Text style={styles.jobMetaLabel}>LOCATION</Text>
            <Text style={styles.jobMetaValue} numberOfLines={1}>
              {location || 'Location unavailable'}
            </Text>
          </View>
        </View>
      </ListItemTouchableOpacity>
      <View style={styles.jobCardFooter}>
        <View style={styles.jobAmountGroup}>
          <Text style={styles.jobAmountLabel}>BOOKING TOTAL</Text>
          <Text
            style={styles.jobAmount}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            ₹
            {Number(job.amountPayable || 0).toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </Text>
        </View>
        <View style={styles.jobDetailActionGroup}>
          <Text style={styles.jobDetailActionLabel}>Job details</Text>
          <IconActionButton
            accessibilityLabel="Open job details and progress"
            icon="arrow-up-right"
            variant="primary"
            onPress={openJobDetails}
            style={styles.jobDetailAction}
          />
        </View>
      </View>
      <DetailsSheet
        visible={timelineExpanded}
        setVisible={visible =>
          visible ? openJobDetails() : closeJobDetails()
        }
        title="Job details & progress"
      >
        <View style={styles.jobDetailHero}>
          <View style={styles.jobDetailHeroHeader}>
            <View style={styles.jobDetailHeroIcon}>
              <Feather name="droplet" size={20} color={colors.primary} />
            </View>
            <View style={styles.jobDetailHeroCopy}>
              <Text style={styles.jobDetailHeroTitle} numberOfLines={2}>
                {job.serviceNameSnapshot || 'Car wash'}
              </Text>
              <Text style={styles.jobDetailHeroVehicle} numberOfLines={1}>
                {car || 'Vehicle details unavailable'}
              </Text>
            </View>
            <View style={[styles.jobStatusBadge, statusBadgeTone]}>
              <Text
                style={[styles.jobStatusText, statusTextTone]}
                numberOfLines={1}
              >
                {job.status}
              </Text>
            </View>
          </View>
          <View style={styles.jobDetailHeroDivider} />
          <View style={styles.jobDetailHeroFooter}>
            <View style={styles.jobDetailHeroMetric}>
              <Text style={styles.jobMetaLabel}>SCHEDULED</Text>
              <Text style={styles.jobMetaValue}>
                {new Date(job.bookingDate).toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}{' '}
                · {job.bookingTime}
              </Text>
            </View>
            <View style={styles.jobDetailHeroMetric}>
              <Text style={styles.jobMetaLabel}>BOOKING TOTAL</Text>
              <Text style={styles.jobAmount}>
                ₹
                {Number(job.amountPayable || 0).toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.timezoneHint}>
          <Feather name="clock" size={13} color={colors.muted} />
          <Text style={styles.timezoneText}>Times shown in India time</Text>
        </View>
        {actionError ? (
          <InfoMessage text={actionError} variant="error" />
        ) : null}
        <SegmentedTabs
          active={detailTab}
          tabs={[
            {value: 'overview', label: 'Job', icon: 'clipboard'},
            {value: 'customer', label: 'Customer', icon: 'user'},
            {value: 'photos', label: 'Photos', icon: 'camera'},
            {value: 'progress', label: 'Progress', icon: 'activity'},
          ]}
          onChange={value =>
            setDetailTab(
              value as 'overview' | 'customer' | 'photos' | 'progress',
            )
          }
        />
        {detailTab === 'overview' ? (
          <>
        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="calendar" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Booking details</Text>
          </View>
          <DetailRow title="Location" value={location || '—'} />
          <CompactJobAction
            title="Navigate to service location"
            icon="navigation"
            onPress={() =>
              openExternalUrl(
                `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                  mapDestination,
                )}`,
              )
            }
          />
          <DetailRow title="Booking status" value={job.status} />
          <DetailRow title="Work status" value={workStatus} />
          <DetailRow
            title="Worker arrival estimate"
            value={
              job.workerEtaAt &&
              !Number.isNaN(new Date(job.workerEtaAt).getTime())
                ? new Date(job.workerEtaAt).toLocaleTimeString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Not shared yet'
            }
          />
          {workStatus === 'NotStarted' ? (
            <View style={styles.etaForm}>
              <TextField
                accessibilityLabel="Estimated arrival in minutes"
                placeholder="Arrival in minutes (1-360)"
                keyboardType="number-pad"
                value={etaMinutes}
                onChangeText={value => {
                  setEtaMinutes(value);
                  setEtaError('');
                }}
                maxLength={3}
                invalid={Boolean(etaError)}
                error={etaError}
              />
              <CompactJobAction
                title="Share ETA with customer"
                icon="send"
                disabled={etaDisabled}
                onPress={submitEta}
              />
            </View>
          ) : null}
          <DetailRow title="Payment type" value={job.paymentType || '—'} />
          <DetailRow title="Payment status" value={job.paymentStatus || '—'} />
          {job.paymentMethod === 'Cash' ? (
            <DetailRow
              title="Cash collection"
              value={
                job.cashCollectionStatus ||
                (job.paymentStatus === 'Paid' ? 'Received' : 'NotRecorded')
              }
            />
          ) : null}
          {job.paymentType === 'Membership' ? (
            <DetailRow
              title="Membership"
              value={
                typeof job.membershipId === 'string'
                  ? job.membershipId
                  : job.membershipId?._id || 'Membership wash'
              }
            />
          ) : null}
          <DetailRow
            title="Entry / parking instructions"
            value={job.remarks || 'No booking note'}
          />
          {carDetails?.imageUrl ? (
            <RemoteImage
              source={{ uri: carDetails.imageUrl }}
              style={styles.vehiclePhoto}
              resizeMode="cover"
            />
          ) : null}
          <DetailRow title="Color" value={carDetails?.color || '—'} />
          <DetailRow title="Vehicle type" value={carDetails?.carType || '—'} />
          <DetailRow title="Parking" value={carDetails?.parkingSlot || '—'} />
        </View>
        </>
        ) : null}
        {detailTab === 'customer' ? (
          <>
        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="user" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Customer details</Text>
          </View>
          {customer ? (
            <>
              <View style={styles.customerIdentity}>
                {customer.imageUrl ? (
                  <RemoteImage
                    source={{ uri: customer.imageUrl }}
                    style={styles.customerAvatar}
                  />
                ) : (
                  <View
                    style={[
                      styles.customerAvatar,
                      styles.customerAvatarPlaceholder,
                    ]}
                  >
                    <Feather name="user" size={19} color={colors.primary} />
                  </View>
                )}
                <Text style={styles.title}>{customer.name || 'Customer'}</Text>
              </View>
              <DetailRow title="Phone" value={customer.phone || '—'} />
              {customer.phone ? (
                <CompactJobAction
                  title="Call customer"
                  icon="phone-call"
                  onPress={() => openExternalUrl(`tel:${customer.phone}`)}
                />
              ) : null}
              <DetailRow title="Email" value={customer.email || '—'} />
              <DetailRow title="Address" value={customer.address || '—'} />
            </>
          ) : (
            <Text style={styles.copy}>Customer details are unavailable.</Text>
          )}
        </View>
        </>
        ) : null}
        {detailTab === 'photos' ? (
          <>
        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="camera" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Cleaning photos</Text>
          </View>
          {!photoPreviews.beforePhoto &&
          !photoPreviews.afterPhoto &&
          !job.beforePhoto &&
          !job.afterPhoto ? (
            <Text style={styles.photoPlaceholder}>No photos uploaded for this job.</Text>
          ) : null}
          <View style={styles.photoRow}>
            <View style={styles.photoItem}>
              <Text style={styles.copy}>Before cleaning</Text>
              {photoPreviews.beforePhoto || job.beforePhoto ? (
                <RemoteImage
                  source={{
                    uri: photoPreviews.beforePhoto || job.beforePhoto || '',
                  }}
                  style={styles.photo}
                  onError={event =>
                    setPhotoError(
                      `Before-cleaning photo preview could not load: ${
                        event.nativeEvent.error ||
                        'Image source is unavailable.'
                      }`,
                    )
                  }
                />
              ) : (
                <Text style={styles.photoPlaceholder}>Not uploaded</Text>
              )}
            </View>
            <View style={styles.photoItem}>
              <Text style={styles.copy}>After cleaning</Text>
              {photoPreviews.afterPhoto || job.afterPhoto ? (
                <RemoteImage
                  source={{
                    uri: photoPreviews.afterPhoto || job.afterPhoto || '',
                  }}
                  style={styles.photo}
                  onError={event =>
                    setPhotoError(
                      `After-cleaning photo preview could not load: ${
                        event.nativeEvent.error ||
                        'Image source is unavailable.'
                      }`,
                    )
                  }
                />
              ) : (
                <Text style={styles.photoPlaceholder}>Not uploaded</Text>
              )}
            </View>
          </View>
        </View>
        </>
        ) : null}
        {detailTab === 'progress' ? (
          <>
        {!isFinal && workStatus !== 'Completed' ? (
          <SegmentedTabs
            active={progressStep}
            tabs={[
              {value: 'prepare', label: 'Prepare', icon: 'clipboard'},
              {value: 'work', label: 'Work', icon: 'droplet'},
              {value: 'timeline', label: 'Timeline', icon: 'clock'},
            ]}
            onChange={value =>
              setProgressStep(value as 'prepare' | 'work' | 'timeline')
            }
          />
        ) : null}
        {progressStep === 'timeline' ? (
          <>
        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="check-square" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Before-service inspection</Text>
          </View>
          {job.vehicleInspection ? (
            <>
              {inspectionQuestions.map(([key, title]) => (
                <DetailRow
                  key={key}
                  title={title}
                  value={job.vehicleInspection?.[key] || '—'}
                />
              ))}
              <Text style={styles.copy}>
                {job.vehicleInspection.notes || 'No inspection notes'}
              </Text>
            </>
          ) : (
            <Text style={styles.copy}>Inspection not completed.</Text>
          )}
        </View>

        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="check-square" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Cleaning checklist</Text>
          </View>
          {[
            ['Exterior wash', 'exteriorWash'],
            ['Interior cleaning', 'interiorCleaning'],
            ['Dashboard', 'dashboard'],
            ['Tyre dressing', 'tyreDressing'],
            ['Vacuum cleaning', 'vacuumCleaning'],
          ].map(([title, key]) => {
            const checked =
              job.cleaningChecklist?.[
                key as keyof NonNullable<Booking['cleaningChecklist']>
              ] ?? false;
            return (
              <View key={key} style={styles.detailRow}>
                <Text style={styles.copy}>{title}</Text>
                <Text
                  style={
                    checked ? styles.checklistDone : styles.checklistPending
                  }
                >
                  {checked ? 'Done' : 'Pending'}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="file-text" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Worker notes</Text>
          </View>
          <Text style={styles.copy}>
            {job.workerNotes || 'No worker notes'}
          </Text>
        </View>

        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="activity" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Work timeline</Text>
          </View>
          <View style={styles.timeline}>
            {(job.workSessions || []).map((session, index) => {
              const isLast = index === (job.workSessions?.length || 0) - 1;
              return (
                <View
                  key={`${session.startedAt}-${index}`}
                  style={styles.timelineItem}
                >
                  <View style={styles.timelineMarker} />
                  <View style={styles.timelineContent}>
                    <Text style={styles.timelineTitle}>
                      {index === 0 ? 'Work started' : 'Work resumed'}
                    </Text>
                    <Text style={styles.copy}>
                      {formatTimelineTime(session.startedAt)}
                    </Text>
                    {session.endedAt ? (
                      <>
                        <Text style={styles.timelineTitle}>
                          {workStatus === 'Completed' && isLast
                            ? 'Work completed'
                            : 'Work paused'}
                        </Text>
                        <Text style={styles.copy}>
                          {formatTimelineTime(session.endedAt)}
                          {typeof session.durationSeconds === 'number'
                            ? ` · ${formatDuration(session.durationSeconds)}`
                            : ''}
                        </Text>
                      </>
                    ) : (
                      <Text style={styles.timelineActive}>Session active</Text>
                    )}
                  </View>
                </View>
              );
            })}
            {job.workCompletedAt && !job.workSessions?.length ? (
              <View style={styles.timelineItem}>
                <View style={styles.timelineMarker} />
                <View style={styles.timelineContent}>
                  <Text style={styles.timelineTitle}>Work completed</Text>
                  <Text style={styles.copy}>
                    {formatTimelineTime(job.workCompletedAt)}
                  </Text>
                </View>
              </View>
            ) : null}
            {!job.workSessions?.length && !job.workCompletedAt ? (
              <Text style={styles.copy}>No work sessions recorded yet.</Text>
            ) : null}
          </View>
        </View>
        <View style={styles.detailsSection}>
          <View style={styles.sectionHeading}>
            <Feather name="clock" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Work summary</Text>
          </View>
          <DetailRow
            title="Total working time"
            value={formatDuration(elapsedSeconds)}
          />
          <DetailRow
            title="Completed at"
            value={
              job.workCompletedAt
                ? formatTimelineTime(job.workCompletedAt)
                : 'Not completed'
            }
          />
        </View>
          </>
        ) : null}
        {progressStep === 'prepare' ? (
          <>
        {shouldShowStartWorkAction(job) ? (
          <>
            {job.customerAttendanceStatus === 'NoShowReported' ? (
              <InfoMessage
                text="Customer availability report is awaiting administrator review."
                variant="error"
              />
            ) : job.customerAttendanceStatus === 'NoShowConfirmed' ? (
              <InfoMessage
                text="Customer no-show was confirmed by an administrator."
                variant="error"
              />
            ) : !job.vehicleQrVerifiedForWorker &&
              noShowGraceElapsed(job, now) ? (
              <CompactJobAction
                title="Report customer unavailable"
                icon="user-x"
                variant="danger"
                onPress={onReportNoShow}
                disabled={noShowDisabled || !isBookingDateToday}
              />
            ) : null}
            {!requireCarScan ? null : job.vehicleQrVerifiedForWorker ? (
              <Text style={styles.qrVerifiedText}>
                Car QR verified for this wash.
              </Text>
            ) : (
              <CompactJobAction
                title="Scan car QR code"
                icon="maximize"
                onPress={onScanVehicle}
                disabled={qrDisabled || !isBookingDateToday}
              />
            )}
            {!job.beforePhoto && !photoPreviews.beforePhoto ? (
              <CompactJobAction
                title="Take before-cleaning photo"
                icon="camera"
                onPress={() => choosePhoto('beforePhoto')}
                disabled={progressDisabled || !isBookingDateToday}
              />
            ) : (
              <CompactJobAction
                title="Remove before-cleaning photo"
                icon="trash-2"
                variant="danger"
                onPress={() => removePhoto('beforePhoto')}
                disabled={progressDisabled || !isBookingDateToday}
              />
            )}
            <View style={styles.inspectionSection}>
              <Text style={styles.sectionTitle}>
                Before-service vehicle inspection
              </Text>
              <Text style={styles.copy}>
                Record the condition before work. This does not change the
                quoted price; do not perform extra services without customer
                approval.
              </Text>
              {inspectionQuestions.map(([key, title]) => (
                <View key={key} style={styles.inspectionQuestion}>
                  <Text style={styles.inspectionLabel}>{title}</Text>
                  <View style={styles.inspectionChoices}>
                    {(['Yes', 'No'] as const).map(answer => {
                      const selected = inspectionDraft[key] === answer;
                      return (
                        <TouchableOpacity
                          key={answer}
                          accessibilityRole="radio"
                          accessibilityState={{
                            selected,
                            disabled: progressDisabled || !isBookingDateToday,
                          }}
                          disabled={progressDisabled || !isBookingDateToday}
                          onPress={() => {
                            setInspectionDraft(current => ({
                              ...current,
                              [key]: answer,
                            }));
                            setInspectionErrors(current => ({
                              ...current,
                              [key]: '',
                            }));
                          }}
                          style={[
                            styles.inspectionChoice,
                            selected && styles.inspectionChoiceSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.inspectionChoiceText,
                              selected && styles.inspectionChoiceTextSelected,
                            ]}
                          >
                            {answer}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <FormFieldError message={inspectionErrors[key]} />
                </View>
              ))}
              <TextField
                accessibilityLabel="Vehicle inspection notes"
                placeholder={
                  inspectionNotesRequired
                    ? 'Inspection notes required for flagged conditions'
                    : 'Inspection notes (optional)'
                }
                value={inspectionDraft.notes}
                onChangeText={value => {
                  setInspectionDraft(current => ({ ...current, notes: value }));
                  setInspectionNotesError('');
                }}
                multiline
                maxLength={1000}
                style={styles.notesInput}
                invalid={Boolean(inspectionNotesError)}
                error={inspectionNotesError}
              />
              <CompactJobAction
                title={
                  job.vehicleInspectionCompletedForWorker
                    ? 'Update vehicle inspection'
                    : 'Save vehicle inspection'
                }
                icon="save"
                onPress={saveInspection}
                disabled={
                  progressDisabled ||
                  !isBookingDateToday
                }
              />
              {job.vehicleInspectionCompletedForWorker ? (
                <Text style={styles.inspectionSaved}>Inspection saved.</Text>
              ) : null}
            </View>
            <CompactJobAction
              title="Start work"
              icon="play"
              onPress={() => onAction('start')}
              disabled={
                disabled ||
                !startAllowed ||
                !job.beforePhoto ||
                (requireCarScan && !job.vehicleQrVerifiedForWorker) ||
                !job.vehicleInspectionCompletedForWorker ||
                job.vehicleInspection?.vehicleCategoryMatches !== 'Yes' ||
                job.vehicleInspection?.serviceApplicable !== 'Yes'
              }
            />
            {job.vehicleInspectionCompletedForWorker &&
            (job.vehicleInspection?.vehicleCategoryMatches !== 'Yes' ||
              job.vehicleInspection?.serviceApplicable !== 'Yes') ? (
              <InfoMessage
                text="Resolve the vehicle category or service mismatch with an administrator before starting."
                variant="error"
              />
            ) : !job.vehicleInspectionCompletedForWorker ? (
              <Text style={styles.copy}>
                Save the full inspection before starting this service.
              </Text>
            ) : null}
          </>
        ) : null}
        </>
        ) : null}
        {progressStep === 'work' && workStatus === 'Working' ? (
          <View style={styles.compactActionGroup}>
            <CompactJobAction
              title="Pause"
              icon="pause"
              onPress={() => onAction('stop')}
              disabled={disabled || !otherActionsAllowed}
            />
            <CompactJobAction
              title="Complete"
              icon="check-circle"
              onPress={completeWork}
              disabled={disabled || !otherActionsAllowed || !canComplete}
            />
          </View>
        ) : progressStep === 'work' && !isFinal && workStatus === 'Paused' ? (
          <View style={styles.compactActionGroup}>
            <CompactJobAction
              title="Resume"
              icon="play"
              onPress={() => onAction('resume')}
              disabled={disabled || !otherActionsAllowed}
            />
            <CompactJobAction
              title="Complete"
              icon="check-circle"
              onPress={completeWork}
              disabled={disabled || !otherActionsAllowed || !canComplete}
            />
          </View>
        ) : null}
        {progressStep === 'work' ? (
          <>
        {!isFinal ? (
          <View style={styles.progressSection}>
            <View style={styles.sectionHeading}>
              <Feather name="pause-circle" size={16} color={colors.primary} />
              <Text style={styles.sectionTitle}>Request task pause</Text>
            </View>
            <TextField
              accessibilityLabel="Task pause reason"
              placeholder="Why is this task unavailable?"
              value={pauseReason}
              onChangeText={value => {
                setPauseReason(value);
                setPauseError('');
              }}
              multiline
              maxLength={1000}
              invalid={Boolean(pauseError)}
              error={pauseError}
            />
            <CompactJobAction
              title={pauseRequestMutation.isLoading ? 'Sending...' : 'Send pause request'}
              icon="pause-circle"
              onPress={submitPauseRequest}
              disabled={pauseRequestMutation.isLoading || disabled}
            />
          </View>
        ) : null}
        {!isFinal &&
        workStatus !== 'NotStarted' &&
        workStatus !== 'Completed' ? (
          <View style={styles.progressSection}>
            <View style={styles.sectionHeading}>
              <Feather name="edit-3" size={16} color={colors.primary} />
              <Text style={styles.sectionTitle}>Update job progress</Text>
            </View>
            {checklistItems.map(([key, title]) => (
              <TouchableOpacity
                key={key}
                accessibilityRole="checkbox"
                accessibilityState={{
                  checked: checklist[key],
                  disabled: progressDisabled,
                }}
                disabled={progressDisabled || !isBookingDateToday}
                onPress={() =>
                  onProgress({
                    cleaningChecklist: {
                      ...checklist,
                      [key]: !checklist[key],
                    },
                  })
                }
                style={styles.checklistRow}
              >
                <Feather
                  name={checklist[key] ? 'check-circle' : 'circle'}
                  size={18}
                  color={checklist[key] ? colors.success : colors.muted}
                />
                <Text style={styles.checklistLabel}>{title}</Text>
              </TouchableOpacity>
            ))}
            {photoPreviews.afterPhoto || job.afterPhoto ? (
              <RemoteImage
                source={{
                  uri: photoPreviews.afterPhoto || job.afterPhoto || '',
                }}
                style={styles.photo}
                onError={event =>
                  setPhotoError(
                    `After-cleaning photo preview could not load: ${
                      event.nativeEvent.error || 'Image source is unavailable.'
                    }`,
                  )
                }
              />
            ) : null}
            {job.afterPhoto || photoPreviews.afterPhoto ? (
              <CompactJobAction
                title="Remove after-cleaning photo"
                icon="trash-2"
                variant="danger"
                onPress={() => removePhoto('afterPhoto')}
                disabled={progressDisabled || !isBookingDateToday}
              />
            ) : (
              <CompactJobAction
                title="Take after-cleaning photo"
                icon="camera"
                variant="secondary"
                onPress={() => choosePhoto('afterPhoto')}
                disabled={progressDisabled || !isBookingDateToday}
              />
            )}
            <TextField
              accessibilityLabel="Cleaning notes"
              placeholder="Cleaning notes (optional)"
              value={notes}
              onChangeText={setNotes}
              multiline
              maxLength={1000}
              style={styles.notesInput}
            />
            <CompactJobAction
              title="Save notes"
              icon="save"
              onPress={() => onProgress({ workerNotes: notes })}
              disabled={progressDisabled || !isBookingDateToday}
            />
          </View>
        ) : null}
          </>
        ) : null}
        {photoError ? <InfoMessage text={photoError} variant="error" /> : null}
        {!isFinal && workStatus !== 'NotStarted' && !canComplete ? (
          <Text style={styles.copy}>
            Add the after photo and complete every checklist item to finish.
          </Text>
        ) : null}
        {!isFinal &&
        ((workStatus === 'NotStarted' && !startAllowed) ||
          (workStatus !== 'NotStarted' &&
            workStatus !== 'Completed' &&
            !otherActionsAllowed)) ? (
          <Text style={styles.copy}>
            Work actions are only available on the booking date.
          </Text>
        ) : null}
        {isFinal ? <Text style={styles.copy}>This job is closed.</Text> : null}
        </>
        ) : null}
      </DetailsSheet>
      <Modal
        visible={completionModalVisible}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={closeCompletionModal}
      >
        <KeyboardAvoidingView
          style={styles.completionModalKeyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={styles.completionModalScroll}
            contentContainerStyle={styles.completionModalBackdrop}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.completionModalSheet}>
              <Card style={styles.completionModalCard}>
                <Text style={styles.sectionTitle}>
                  Confirm service completion
                </Text>
                <Text style={styles.copy}>
                  Ask the customer to show the one-time code in their booking
                  details, then enter it here.
                </Text>
                <TextField
                  accessibilityLabel="Customer service completion code"
                  placeholder="6-digit customer code"
                  value={completionOtp}
                  onChangeText={value => {
                    setCompletionOtp(value.replace(/\D/g, '').slice(0, 6));
                    setCompletionOtpError('');
                  }}
                  keyboardType="number-pad"
                  maxLength={6}
                  invalid={Boolean(completionOtpError)}
                  error={completionOtpError}
                />
                {job.paymentType === 'Individual' &&
                job.paymentMethod === 'Cash' &&
                job.paymentStatus !== 'Paid' ? (
                  <>
                    <Text style={styles.copy}>
                      Was ₹{Number(job.amountPayable || 0).toFixed(2)} collected?
                    </Text>
                    <View style={styles.actions}>
                      {([false, true] as const).map(received => (
                        <ActionButton
                          key={String(received)}
                          title={received ? 'Cash received' : 'Not received'}
                          variant={
                            cashReceivedChoice === received
                              ? 'primary'
                              : 'secondary'
                          }
                          onPress={() => {
                            setCashReceivedChoice(received);
                            setCashReceivedError('');
                          }}
                          style={styles.action}
                        />
                      ))}
                    </View>
                    <FormFieldError message={cashReceivedError} />
                  </>
                ) : null}
                <View style={styles.actions}>
                  <ActionButton
                    title="Cancel"
                    variant="secondary"
                    onPress={closeCompletionModal}
                    style={styles.action}
                  />
                  <ActionButton
                    title="Complete service"
                    disabled={disabled || !isBookingDateToday}
                    onPress={() => {
                      const requiresCashChoice =
                        job.paymentType === 'Individual' &&
                        job.paymentMethod === 'Cash' &&
                        job.paymentStatus !== 'Paid';
                      const otpError =
                        completionOtp.length === 6
                          ? ''
                          : 'Enter the 6-digit customer code.';
                      const cashError =
                        requiresCashChoice && cashReceivedChoice === null
                          ? 'Choose whether cash was received.'
                          : '';
                      setCompletionOtpError(otpError);
                      setCashReceivedError(cashError);
                      if (otpError || cashError) return;
                      onAction(
                        'done',
                        job.paymentType === 'Individual' &&
                          job.paymentMethod === 'Cash' &&
                          job.paymentStatus !== 'Paid'
                          ? cashReceivedChoice ?? undefined
                          : undefined,
                        completionOtp,
                      );
                      closeCompletionModal();
                    }}
                    style={styles.action}
                  />
                </View>
              </Card>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </Card>
  );
};

const label = (value: unknown) => {
  if (typeof value === 'string') return '';
  if (!value || typeof value !== 'object') return '';
  const record = value as {
    name?: string;
    flatNumber?: string;
    block?: string;
  };
  return (
    record.name || [record.block, record.flatNumber].filter(Boolean).join(' ')
  );
};

const DetailRow = ({ title, value }: { title: string; value: string }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{title}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
);

const CompactJobAction = ({
  title,
  icon,
  onPress,
  disabled = false,
  variant = 'primary',
}: {
  title: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) => (
  <View style={styles.iconActionRow}>
    <Text style={styles.iconActionLabel}>{title}</Text>
    <IconActionButton
      accessibilityLabel={title}
      icon={icon}
      onPress={onPress}
      disabled={disabled}
      variant={variant}
      style={styles.compactActionIcon}
    />
  </View>
);

const styles = StyleSheet.create({
  list: {},
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  copy: { fontSize: 14, lineHeight: 20, color: colors.muted },
  qrScanner: {
    width: '100%',
    height: 320,
    marginVertical: 12,
    borderRadius: 12,
    overflow: 'hidden',
  },
  qrVerifiedText: {
    color: colors.success,
    fontSize: 14,
    fontWeight: '700',
  },
  progressSection: {
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE8ED',
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  jobDetailHero: {
    gap: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.primarySoft,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
  },
  jobDetailHeroHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  jobDetailHeroIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  jobDetailHeroCopy: { flex: 1, minWidth: 0, gap: 4 },
  jobDetailHeroTitle: { fontSize: 16, fontWeight: '900', color: colors.ink },
  jobDetailHeroVehicle: { fontSize: 12, color: colors.muted },
  jobDetailHeroDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
  },
  jobDetailHeroFooter: { flexDirection: 'row', gap: 12 },
  jobDetailHeroMetric: { flex: 1, minWidth: 0, gap: 4 },
  timezoneHint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timezoneText: { fontSize: 10, color: colors.muted },
  jobSummary: { gap: 12, padding: 14 },
  jobCard: {
    gap: 0,
    overflow: 'hidden',
    padding: 0,
    borderRadius: 16,
    borderColor: colors.border,
  },
  jobCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  jobServiceIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  jobServiceCopy: { flex: 1, minWidth: 0, gap: 4 },
  jobServiceTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  jobReference: { fontSize: 12, color: colors.muted },
  jobStatusBadge: {
    maxWidth: 106,
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  jobStatusBadgeComplete: { backgroundColor: '#E8F5EE' },
  jobStatusBadgeWorking: { backgroundColor: '#EAF0FF' },
  jobStatusBadgePaused: { backgroundColor: '#FFF4E5' },
  jobStatusBadgeWaiting: { backgroundColor: colors.paleBlue },
  jobStatusBadgeCancelled: { backgroundColor: '#FDECEA' },
  jobStatusText: { fontSize: 10, fontWeight: '800', textAlign: 'center' },
  jobStatusTextComplete: { color: colors.success },
  jobStatusTextWorking: { color: '#526BC4' },
  jobStatusTextPaused: { color: '#A15C00' },
  jobStatusTextWaiting: { color: colors.primaryDark },
  jobStatusTextCancelled: { color: colors.danger },
  jobMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  jobMetaIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#F1F6F7',
  },
  jobMetaCopy: { flex: 1, minWidth: 0, gap: 2 },
  jobMetaLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.muted,
  },
  jobMetaValue: { fontSize: 12, fontWeight: '600', color: colors.ink },
  jobCardFooter: {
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
  jobAmountGroup: { flex: 1, minWidth: 0, gap: 2 },
  jobAmountLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.muted,
  },
  jobAmount: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.primaryDark,
  },
  jobDetailActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  jobDetailActionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  jobDetailAction: {
    width: 40,
    height: 40,
    borderRadius: 14,
  },
  iconActionRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingLeft: 10,
    paddingRight: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  iconActionLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
  },
  compactActionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
  },
  compactActionGroup: {gap: 8},
  timeline: {
    gap: 10,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    paddingLeft: 12,
  },
  detailsSection: {
    gap: 12,
    marginHorizontal: 2,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
  },
  completionModalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  completionModalKeyboardAvoiding: {flex: 1},
  completionModalScroll: {flex: 1},
  completionModalSheet: {
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    overflow: 'hidden',
  },
  completionModalCard: {padding: 18, gap: 12},
  etaForm: {gap: 8},
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  vehiclePhoto: {
    width: '100%',
    height: 150,
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  customerIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  customerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  customerAvatarPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paleBlue,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: { flex: 1, fontSize: 12, color: colors.muted },
  detailValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    color: colors.ink,
    fontWeight: '600',
  },
  timelineItem: { flexDirection: 'row', gap: 8 },
  timelineMarker: {
    width: 8,
    height: 8,
    marginTop: 6,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  timelineContent: { flex: 1, gap: 2 },
  timelineTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  timelineActive: { fontSize: 12, fontWeight: '600', color: colors.success },
  photoRow: { flexDirection: 'row', gap: 8 },
  photoItem: { flex: 1, gap: 4 },
  photoPlaceholder: {
    height: 110,
    textAlign: 'center',
    textAlignVertical: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.canvas,
    color: colors.muted,
    fontSize: 12,
  },
  checklistDone: { fontSize: 12, fontWeight: '700', color: colors.success },
  checklistPending: { fontSize: 12, color: colors.muted },
  checklistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E4EBEF',
    borderRadius: 12,
    backgroundColor: '#FBFCFD',
  },
  checklistLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.ink,
  },
  inspectionSection: {
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: '#FBFCFD',
  },
  inspectionQuestion: {
    gap: 6,
  },
  inspectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.ink,
  },
  inspectionChoices: {
    flexDirection: 'row',
    gap: 8,
  },
  inspectionChoice: {
    minWidth: 68,
    alignItems: 'center',
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.canvas,
  },
  inspectionChoiceSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.paleBlue,
  },
  inspectionChoiceText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  inspectionChoiceTextSelected: {
    color: colors.primary,
  },
  inspectionSaved: {
    color: colors.success,
    fontSize: 12,
    fontWeight: '700',
  },
  notesInput: {
    minHeight: 82,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    color: colors.ink,
    backgroundColor: '#FBFCFD',
  },
  photo: {
    width: '100%',
    height: 190,
    borderRadius: 10,
    backgroundColor: colors.canvas,
  },
  actions: { flexDirection: 'row' },
  action: { flex: 1 },
  actionNext: { marginLeft: 8 },
  calendarCard: {gap: 14, marginBottom: 8, padding: 14, borderRadius: 18},
  monthNavigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  monthHeading: {flex: 1, minWidth: 0, gap: 4},
  monthEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.muted,
  },
  monthControls: {flexDirection: 'row', alignItems: 'center', gap: 6},
  monthArrow: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  monthLabel: {
    textAlign: 'left',
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  todayButton: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  todayButtonText: {
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '800',
  },
  stats: {flexDirection: 'row', gap: 6},
  stat: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.canvas,
  },
  statTop: {flexDirection: 'row', alignItems: 'center', gap: 6},
  statNumber: {fontSize: 14, fontWeight: '900', color: colors.ink},
  statLabel: {fontSize: 10, fontWeight: '700', color: colors.muted},
  calendarSurface: {
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.canvas,
  },
  weekdays: {flexDirection: 'row', marginBottom: 4},
  weekday: {
    width: '14.2857%',
    paddingVertical: 10,
    textAlign: 'center',
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 4,
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingVertical: 6,
  },
  calendarDay: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    gap: 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: '#F7F9FA',
  },
  calendarDayEmpty: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  today: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  daySelected: {backgroundColor: colors.primary, borderColor: colors.primary},
  dayNumber: {fontSize: 14, fontWeight: '800', color: colors.ink},
  dayCount: {
    overflow: 'hidden',
    paddingHorizontal: 4,
    paddingVertical: 2,
    minWidth: 18,
    textAlign: 'center',
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  dayTextSelected: { color: colors.white },
  dayCountSelected: {
    backgroundColor: 'rgba(255,255,255,0.20)',
    color: colors.white,
  },
  dayHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    marginBottom: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
  },
  dayHeadingIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  dayHeadingCopy: {flex: 1, gap: 4},
  dayEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: colors.muted,
  },
  dayCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
  },
  dayCountValue: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  dayTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  activeFilters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeFilterLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  activeFilterChip: {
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
  searchHint: {
    flex: 1,
    fontSize: 10,
    color: colors.muted,
    textAlign: 'right',
  },
  emptyStateCard: {
    gap: 12,
    padding: 18,
    borderRadius: 12,
    borderColor: '#DCE8ED',
  },
  emptyStateHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  emptyStateIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  emptyStateCopy: { flex: 1, gap: 4 },
  emptyStateEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  emptyStateTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  emptyStateDescription: { fontSize: 12, lineHeight: 18, color: colors.muted },
});

export default WorkerJobsScreen;
