import React, {useState} from 'react';
import {RefreshControl, StyleSheet} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import RemoteImage from '../../components/mobile/RemoteImage';
import {
  Card,
  colors,
  DetailsSheet,
  ListItemEntrance,
  ListItemTouchableOpacity,
  Page,
  SegmentedTabs,
} from '../../components/mobile/ui';
import {useGetWorkerDashboardQuery} from '../../store/worker.api';
import {useAppSelector} from '../../store/hooks';
import {Booking} from '../../store/types';
import {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import {NavigatorParamList} from '../../navigators/navigation-route';
import Feather from 'react-native-vector-icons/Feather';
import LinearGradient from 'react-native-linear-gradient';
import {NotificationBellButton} from '../../components/mobile/notification-bell-button';

type Props = BottomTabScreenProps<NavigatorParamList, 'WorkerDashboard'>;

const formatMoney = (amount: number) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const WorkerHomeScreen = ({navigation}: Props) => {
  const user = useAppSelector(state => state.auth.user);
  const [selectedJob, setSelectedJob] = useState<Booking | null>(null);
  const [detailTab, setDetailTab] = useState<
    'overview' | 'customer' | 'progress' | 'photos'
  >('overview');
  const {data, isLoading, isError, refetch, isFetching} =
    useGetWorkerDashboardQuery();
  const dashboard = data?.data;

  return (
    <Page
      headerAction={
        <NotificationBellButton
          onPress={() => navigation.navigate('NotificationScreen')}
        />
      }
      listData={
        isLoading || isError
          ? []
          : dashboard?.recentBookings?.slice(0, 4) ?? []
      }
      isLoading={isLoading}
      isFetching={isFetching}
      isError={isError}
      errorMessage="Could not load your worker overview."
      emptyTitle="No assignments yet"
      emptyMessage="New jobs will appear here when assigned to you."
      listKeyExtractor={job => job._id}
      renderListItem={({item: job, index}) => {
        const date = new Date(job.bookingDate);
        const jobStatus = job.workStatus || job.status;
        const jobStatusLabel =
          jobStatus === 'NotStarted'
            ? 'Not started'
            : jobStatus === 'InProgress'
            ? 'In progress'
            : jobStatus;
        const jobStatusTone =
          jobStatus === 'Completed'
            ? styles.statusBadgeComplete
            : jobStatus === 'Working' || jobStatus === 'InProgress'
            ? styles.statusBadgeWorking
            : jobStatus === 'Paused'
            ? styles.statusBadgePaused
            : jobStatus === 'Cancelled'
            ? styles.statusBadgeCancelled
            : styles.statusBadgeWaiting;
        const jobStatusTextTone =
          jobStatus === 'Completed'
            ? styles.statusTextComplete
            : jobStatus === 'Working' || jobStatus === 'InProgress'
            ? styles.statusTextWorking
            : jobStatus === 'Paused'
            ? styles.statusTextPaused
            : jobStatus === 'Cancelled'
            ? styles.statusTextCancelled
            : styles.statusTextWaiting;
        const dateLabel = Number.isNaN(date.getTime())
          ? 'Date unavailable'
          : date.toLocaleDateString(undefined, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            });
        return (
          <ListItemTouchableOpacity
            accessibilityLabel={`View ${job.serviceNameSnapshot || 'job'} details`}
            entranceIndex={index}
            onPress={() => setSelectedJob(job)}>
            <Card style={styles.jobCard}>
              <View style={styles.jobCardHeader}>
                <View style={styles.jobIcon}>
                  <Feather name="droplet" size={18} color={colors.primary} />
                </View>
                <View style={styles.jobHeading}>
                  <Text style={styles.jobTitle} numberOfLines={2}>
                    {job.serviceNameSnapshot || 'Car wash'}
                  </Text>
                  <Text style={styles.jobDate} numberOfLines={1}>
                    {dateLabel} · {job.bookingTime}
                  </Text>
                </View>
                <View style={[styles.statusBadge, jobStatusTone]}>
                  <Text
                    style={[styles.status, jobStatusTextTone]}
                    numberOfLines={1}>
                    {jobStatusLabel}
                  </Text>
                </View>
              </View>
              <View style={styles.jobDivider} />
              <JobDetail
                icon="map-pin"
                text={[entityLabel(job.societyId), entityLabel(job.flatId)]
                  .filter(Boolean)
                  .join(' · ') || 'Location unavailable'}
              />
              <View style={styles.jobFooter}>
                <View style={styles.vehicleDetail}>
                  <JobDetail
                    icon="truck"
                    text={entityLabel(job.carId) || 'Car details unavailable'}
                  />
                </View>
                {job.paymentMethod === 'Cash' ? (
                  <View style={styles.amountPill}>
                    <Text style={styles.amountLabel}>BOOKING TOTAL</Text>
                    <Text
                      style={styles.jobAmount}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}>
                      {formatMoney(job.amountPayable)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.listItemFooter}>
                <Text style={styles.listItemFooterText}>View job details</Text>
                <Feather name="chevron-right" size={16} color={colors.primary} />
              </View>
            </Card>
          </ListItemTouchableOpacity>
        );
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
      <LinearGradient
        colors={[colors.primaryDark, colors.primary]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={styles.hero}
      >
        <View style={styles.heroDecoration} />
        <View
          pointerEvents="none"
          accessible={false}
          style={styles.washMotif}
        >
          <Feather
            name="truck"
            size={58}
            color="rgba(255,255,255,0.22)"
          />
          <Feather
            name="droplet"
            size={18}
            color="rgba(255,255,255,0.42)"
          />
        </View>
        <View style={styles.heroHeader}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroEyebrow}>WORKER DASHBOARD</Text>
            <Text style={styles.heroTitle}>
              Hello {user?.name?.trim().split(/\s+/)[0] || 'there'}
            </Text>
          </View>
        </View>
        <Text style={styles.heroSubtitle}>
          Stay on top of today’s washes and your assigned jobs.
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('WorkerJobs')}
          activeOpacity={0.8}
          style={styles.jobsButton}>
          <Feather name="briefcase" size={16} color={colors.primaryDark} />
          <Text style={styles.jobsButtonText}>Open my schedule</Text>
          <Feather
            name="arrow-up-right"
            size={17}
            color={colors.primaryDark}
          />
        </TouchableOpacity>
      </LinearGradient>
      {dashboard ? (
        <>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Work overview</Text>
            <Text style={styles.sectionCaption}>AT A GLANCE</Text>
          </View>
          <View style={styles.stats}>
            <ListItemEntrance index={0} style={styles.statEntrance}>
              <Stat
                title="Assigned jobs"
                count={dashboard.assignedBookings}
                icon="briefcase"
                tint="teal"
              />
            </ListItemEntrance>
            <ListItemEntrance index={1} style={styles.statEntrance}>
              <Stat
                title="Pending"
                count={dashboard.pendingJobs}
                icon="clock"
                tint="orange"
              />
            </ListItemEntrance>
            <ListItemEntrance index={2} style={styles.statEntrance}>
              <Stat
                title="Today"
                count={dashboard.todayJobs}
                icon="calendar"
                tint="blue"
              />
            </ListItemEntrance>
            <ListItemEntrance index={3} style={styles.statEntrance}>
              <Stat
                title="Completed"
                count={dashboard.completedJobs}
                icon="check-circle"
                tint="green"
              />
            </ListItemEntrance>
          </View>
        </>
      ) : null}
      <View style={styles.sectionHeader}>
        <View style={styles.recentHeading}>
          <Text style={styles.sectionTitle}>Recent assignments</Text>
          <Text style={styles.sectionCaption}>LATEST JOBS</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('WorkerJobs')}
          style={styles.allJobsButton}>
          <Text style={styles.link}>View schedule</Text>
          <Feather name="arrow-right" size={15} color={colors.primary} />
        </TouchableOpacity>
      </View>
      {null}
      <DetailsSheet
        visible={Boolean(selectedJob)}
        setVisible={visible => {
          if (!visible) {
            setSelectedJob(null);
            setDetailTab('overview');
          }
        }}
        title="Assignment details">
        {selectedJob ? (
          <>
            <View style={styles.detailHero}>
              <View style={styles.detailHeroTop}>
                <View style={styles.detailHeroIcon}>
                  <Feather name="droplet" size={20} color={colors.white} />
                </View>
                <View style={styles.detailHeroCopy}>
                  <Text style={styles.detailEyebrow}>ASSIGNMENT</Text>
                  <Text style={styles.detailHeroTitle} numberOfLines={2}>
                    {selectedJob.serviceNameSnapshot || 'Car wash'}
                  </Text>
                  <Text style={styles.detailHeroSubtitle} numberOfLines={1}>
                    {entityLabel(selectedJob.carId) || 'Vehicle details unavailable'}
                  </Text>
                </View>
                <View style={styles.detailStatus}>
                  <Text style={styles.detailStatusText} numberOfLines={1}>
                    {selectedJob.workStatus || selectedJob.status}
                  </Text>
                </View>
              </View>
              <View style={styles.detailHeroDivider} />
              <View style={styles.detailHeroBottom}>
                {selectedJob.paymentMethod === 'Cash' ? (
                  <View>
                    <Text style={styles.detailAmountLabel}>BOOKING TOTAL</Text>
                    <Text
                      style={styles.detailAmount}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}>
                      {formatMoney(selectedJob.amountPayable)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.detailSchedule}>
                  <Feather name="calendar" size={15} color="#B5E4E2" />
                  <Text style={styles.detailScheduleText}>
                    {new Date(selectedJob.bookingDate).toLocaleDateString('en-IN')} ·{' '}
                    {selectedJob.bookingTime}
                  </Text>
                </View>
              </View>
            </View>
            <SegmentedTabs
              active={detailTab}
              tabs={[
                {value: 'overview', label: 'Overview', icon: 'clipboard'},
                {value: 'progress', label: 'Progress', icon: 'activity'},
                {value: 'photos', label: 'Photos', icon: 'camera'},
              ]}
              onChange={value =>
                setDetailTab(value as 'overview' | 'progress' | 'photos')
              }
            />
            {detailTab === 'overview' ? (
              <>
            <DetailSection icon="clipboard" title="Booking details">
              <WorkerDetail
                title="Vehicle"
                value={entityLabel(selectedJob.carId) || 'Car details unavailable'}
              />
              <WorkerDetail
                title="Location"
                value={[entityLabel(selectedJob.societyId), entityLabel(selectedJob.flatId)]
                  .filter(Boolean)
                  .join(' · ') || 'Location unavailable'}
              />
              <WorkerDetail title="Booking status" value={selectedJob.status} />
              <WorkerDetail
                title="Work status"
                value={selectedJob.workStatus || 'Not started'}
              />
              {selectedJob.membershipId ? (
                <WorkerDetail
                  title="Membership"
                  value={
                    typeof selectedJob.membershipId === 'string'
                      ? selectedJob.membershipId
                      : selectedJob.membershipId._id || 'Membership wash'
                  }
                />
              ) : null}
            </DetailSection>

            <DetailSection icon="credit-card" title="Payment">
              <WorkerDetail title="Payment type" value={selectedJob.paymentType || '—'} />
              <WorkerDetail
                title="Method / status"
                value={`${selectedJob.paymentMethod || '—'} · ${selectedJob.paymentStatus || '—'}`}
              />
              <WorkerDetail
                title="Cash collection"
                value={selectedJob.cashCollectionStatus || '—'}
              />
            </DetailSection>
              </>
            ) : null}
            {detailTab === 'progress' ? (
              <>
            <DetailSection icon="check-square" title="Cleaning checklist">
            {[
              {label: 'Exterior wash', checked: selectedJob.cleaningChecklist?.exteriorWash},
              {label: 'Interior cleaning', checked: selectedJob.cleaningChecklist?.interiorCleaning},
              {label: 'Dashboard', checked: selectedJob.cleaningChecklist?.dashboard},
              {label: 'Tyre dressing', checked: selectedJob.cleaningChecklist?.tyreDressing},
              {label: 'Vacuum cleaning', checked: selectedJob.cleaningChecklist?.vacuumCleaning},
            ].map(({label, checked}) => (
              <WorkerDetail
                key={label}
                title={label}
                value={checked ? 'Done' : 'Pending'}
              />
            ))}
            </DetailSection>

            {selectedJob.remarks || selectedJob.workerNotes ? (
              <DetailSection icon="file-text" title="Notes">
                {selectedJob.remarks ? (
                  <WorkerDetail title="Booking note" value={selectedJob.remarks} />
                ) : null}
                {selectedJob.workerNotes ? (
                  <WorkerDetail title="Worker notes" value={selectedJob.workerNotes} />
                ) : null}
              </DetailSection>
            ) : null}

            {selectedJob.workSessions?.length ? (
              <DetailSection icon="clock" title="Work timeline">
                {selectedJob.workSessions.map((session, index) => (
                  <WorkerDetail
                    key={`${session.startedAt}-${index}`}
                    title={index === 0 ? 'Work started' : 'Work resumed'}
                    value={`${new Date(session.startedAt).toLocaleString('en-IN')}${session.endedAt ? ` – ${new Date(session.endedAt).toLocaleString('en-IN')}` : ' · Active'}`}
                  />
                ))}
              </DetailSection>
            ) : null}
              </>
            ) : null}
            {detailTab === 'photos' ? (
              <>
            {selectedJob.beforePhoto || selectedJob.afterPhoto ? (
              <DetailSection icon="camera" title="Cleaning photos">
                <View style={styles.photoRow}>
                  {selectedJob.beforePhoto ? (
                    <View style={styles.photoColumn}>
                      <Text style={styles.photoLabel}>BEFORE</Text>
                      <RemoteImage source={{uri: selectedJob.beforePhoto}} style={styles.photo} />
                    </View>
                  ) : null}
                  {selectedJob.afterPhoto ? (
                    <View style={styles.photoColumn}>
                      <Text style={styles.photoLabel}>AFTER</Text>
                      <RemoteImage source={{uri: selectedJob.afterPhoto}} style={styles.photo} />
                    </View>
                  ) : null}
                </View>
              </DetailSection>
            ) : null}
          </>
        ) : null}
           </>
        ) : null}
      </DetailsSheet>
    </Page>
  );
};

const WorkerDetail = ({title, value}: {title: string; value?: string}) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{title}</Text>
    <Text style={styles.detailValue} selectable>
      {value || '—'}
    </Text>
  </View>
);

const DetailSection = ({
  icon,
  title,
  children,
}: React.PropsWithChildren<{icon: string; title: string}>) => (
  <Card style={styles.detailCard}>
    <View style={styles.detailCardHeading}>
      <View style={styles.detailCardIcon}>
        <Feather name={icon} size={15} color={colors.primary} />
      </View>
      <Text style={styles.detailCardTitle}>{title}</Text>
    </View>
    {children}
  </Card>
);

const statTints = {
  teal: {background: '#E4F3F2', foreground: '#087F8C'},
  orange: {background: '#FFF1E2', foreground: '#BE6A18'},
  blue: {background: '#EAF0FF', foreground: '#526BC4'},
  green: {background: '#E7F5EE', foreground: '#19805B'},
};

const Stat = ({
  title,
  count,
  icon,
  tint,
}: {
  title: string;
  count: number;
  icon: string;
  tint: keyof typeof statTints;
}) => (
  <Card style={styles.stat}>
    <View style={styles.statTop}>
      <View
        style={[
          styles.statIcon,
          {backgroundColor: statTints[tint].background},
        ]}>
        <Feather
          name={icon}
          size={16}
          color={statTints[tint].foreground}
        />
      </View>
      <Text style={styles.statCount}>{count}</Text>
    </View>
    <Text style={styles.statTitle}>{title}</Text>
  </Card>
);

const JobDetail = ({icon, text}: {icon: string; text: string}) => (
  <View style={styles.jobDetail}>
    <Feather name={icon} size={14} color={colors.muted} />
    <Text style={styles.copy} numberOfLines={1}>
      {text}
    </Text>
  </View>
);

const entityLabel = (value: unknown) => {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const record = value as {
    name?: string;
    flatNumber?: string;
    block?: string;
    registrationNumber?: string;
    make?: string;
    model?: string;
  };
  return (
    record.name ||
    [record.registrationNumber, record.make, record.model]
      .filter(Boolean)
      .join(' ') ||
    [record.block, record.flatNumber].filter(Boolean).join(' ') ||
    ''
  );
};

const styles = StyleSheet.create({
  hero: {
    position: 'relative',
    overflow: 'hidden',
    gap: 10,
    padding: 20,
    borderRadius: 8,
  },
  washMotif: {
    position: 'absolute',
    top: 34,
    right: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
  },
  heroDecoration: {
    position: 'absolute',
    top: -62,
    right: -40,
    width: 176,
    height: 176,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroCopy: {flex: 1, gap: 6},
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
    color: '#B5E4E2',
  },
  heroTitle: {fontSize: 22, fontWeight: '800', color: colors.white},
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.78)',
  },
  jobsButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  jobsButtonText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  jobsButtonPressed: {opacity: 0.8},
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionCaption: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: colors.muted,
  },
  stats: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  statEntrance: {width: '48%'},
  stat: {
    width: '100%',
    minHeight: 88,
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 8,
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  statCount: {fontSize: 20, fontWeight: '900', color: colors.ink},
  statTitle: {fontSize: 12, fontWeight: '600', color: colors.muted},
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  recentHeading: {gap: 4},
  sectionTitle: {fontSize: 18, fontWeight: '800', color: colors.ink},
  allJobsButton: {flexDirection: 'row', alignItems: 'center', gap: 6},
  link: {fontSize: 14, fontWeight: '700', color: colors.primary},
  jobCard: {
    gap: 12,
    padding: 16,
    borderRadius: 8,
    borderColor: colors.border,
  },
  jobCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  jobIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  jobHeading: {flex: 1, minWidth: 0, gap: 4},
  jobTitle: {fontSize: 14, fontWeight: '800', color: colors.ink},
  jobDate: {fontSize: 12, fontWeight: '600', color: colors.muted},
  statusBadge: {
    maxWidth: 106,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusBadgeComplete: {backgroundColor: colors.successSoft},
  statusBadgeWorking: {backgroundColor: colors.infoSoft},
  statusBadgePaused: {backgroundColor: colors.warningSoft},
  statusBadgeCancelled: {backgroundColor: colors.dangerSoft},
  statusBadgeWaiting: {backgroundColor: colors.primarySoft},
  status: {fontSize: 10, fontWeight: '800'},
  statusTextComplete: {color: colors.success},
  statusTextWorking: {color: colors.info},
  statusTextPaused: {color: colors.warning},
  statusTextCancelled: {color: colors.danger},
  statusTextWaiting: {color: colors.primaryDark},
  jobDivider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  jobDetail: {flexDirection: 'row', alignItems: 'center', gap: 8},
  jobFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  vehicleDetail: {flex: 1, minWidth: 0},
  amountPill: {
    maxWidth: 132,
    minWidth: 98,
    alignItems: 'flex-end',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.muted,
  },
  jobAmount: {
    maxWidth: '100%',
    fontSize: 16,
    fontWeight: '900',
    color: colors.primaryDark,
  },
  listItemFooter: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  listItemFooterText: {fontSize: 12, fontWeight: '700', color: colors.primary},
  detailHero: {
    overflow: 'hidden',
    gap: 14,
    padding: 18,
    borderRadius: 8,
    backgroundColor: colors.primaryDark,
  },
  detailHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailHeroIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  detailHeroCopy: {flex: 1, minWidth: 0, gap: 4},
  detailEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    color: '#B5E4E2',
  },
  detailHeroTitle: {fontSize: 16, fontWeight: '800', color: colors.white},
  detailHeroSubtitle: {fontSize: 12, color: 'rgba(255,255,255,0.72)'},
  detailStatus: {
    maxWidth: 94,
    flexShrink: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  detailStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.white,
    textAlign: 'center',
  },
  detailHeroDivider: {height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.24)'},
  detailHeroBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  detailAmountLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#B5E4E2',
  },
  detailAmount: {marginTop: 2, fontSize: 22, fontWeight: '900', color: colors.white},
  detailSchedule: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  detailScheduleText: {
    flexShrink: 1,
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.84)',
    textAlign: 'right',
  },
  detailCard: {gap: 10, padding: 14, borderRadius: 8},
  detailCardHeading: {flexDirection: 'row', alignItems: 'center', gap: 10},
  detailCardIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  detailCardTitle: {fontSize: 14, fontWeight: '800', color: colors.ink},
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: {flex: 1, fontSize: 12, color: colors.muted},
  detailValue: {
    flex: 1.25,
    minWidth: 0,
    textAlign: 'right',
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink,
    fontWeight: '600',
  },
  photoRow: {flexDirection: 'row', gap: 10},
  photoColumn: {flex: 1, minWidth: 0, gap: 6},
  photoLabel: {fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: colors.muted},
  photo: {width: '100%', height: 130, borderRadius: 8, backgroundColor: colors.canvas},
  copy: {flex: 1, minWidth: 0, fontSize: 12, color: colors.muted, lineHeight: 18},
  emptyCard: {alignItems: 'flex-start', borderRadius: 8},
  emptyIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  emptyTitle: {fontSize: 16, fontWeight: '800', color: colors.ink},
});

export default WorkerHomeScreen;
