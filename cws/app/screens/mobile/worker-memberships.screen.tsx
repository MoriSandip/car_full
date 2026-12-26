import React, {useEffect, useMemo, useState} from 'react';
import {RefreshControl, StyleSheet} from 'react-native';
import {ThemedText as Text, ThemedView as View} from '../../components/mobile/themed';
import {
  Card,
  colors,
  Page,
} from '../../components/mobile/ui';
import {useLazyGetAssignedBookingsQuery} from '../../store/worker.api';
import type {Booking, RelatedEntity} from '../../store/types';

type PopulatedMembership = Exclude<Booking['membershipId'], string | undefined>;

type WorkerMembership = {
  membership: PopulatedMembership;
  car: RelatedEntity;
  customer?: RelatedEntity;
};

const relationLabel = (value?: RelatedEntity) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.name || '';
};

const carLabel = (value?: RelatedEntity) => {
  if (!value || typeof value === 'string') return value || 'Vehicle unavailable';
  return [
    value.registrationNumber || '',
    [value.make, value.model].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(' - ') || 'Vehicle unavailable';
};

const dateLabel = (value?: string) => {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString();
};

const errorMessage = (error: unknown) => {
  if (!error || typeof error !== 'object') {
    return 'Assigned memberships could not be loaded.';
  }
  const record = error as {
    data?: {message?: string};
    message?: string;
  };
  return (
    record.data?.message ||
    record.message ||
    'Assigned memberships could not be loaded.'
  );
};

const WorkerMembershipsScreen = () => {
  const [loadAssignedBookings] = useLazyGetAssignedBookingsQuery();
  const [memberships, setMemberships] = useState<WorkerMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;

    const loadMemberships = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const firstPage = await loadAssignedBookings(
          {page: 1, limit: 100},
          true,
        ).unwrap();
        const assignedBookings = [...firstPage.data];
        const totalPages = Math.max(1, firstPage.meta?.totalPage ?? 1);
        for (let page = 2; page <= totalPages; page += 1) {
          const response = await loadAssignedBookings(
            {page, limit: 100},
            true,
          ).unwrap();
          assignedBookings.push(...response.data);
        }

        const today = new Date().toISOString().slice(0, 10);
        const uniqueMemberships = new Map<string, WorkerMembership>();
        assignedBookings.forEach(booking => {
          const membership = booking.membershipId;
          if (!membership || typeof membership === 'string' || !membership._id) {
            return;
          }
          if (
            membership.status !== 'Active' ||
            membership.paymentStatus !== 'Paid' ||
            !membership.startDate ||
            !membership.endDate ||
            membership.startDate.slice(0, 10) > today ||
            membership.endDate.slice(0, 10) < today
          ) {
            return;
          }
          uniqueMemberships.set(membership._id, {
            membership,
            car: booking.carId,
            customer: booking.customerId,
          });
        });

        if (active) {
          setMemberships([...uniqueMemberships.values()]);
        }
      } catch (error) {
        if (active) {
          setLoadError(errorMessage(error));
          setMemberships([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadMemberships();
    return () => {
      active = false;
    };
  }, [loadAssignedBookings, refreshVersion]);

  const activeCarCount = useMemo(
    () =>
      new Set(
        memberships.map(({car}) =>
          typeof car === 'object' && car ? car._id || car.registrationNumber : car,
        ),
      ).size,
    [memberships],
  );

  return (
    <Page
      listData={memberships}
      isLoading={loading}
      isFetching={loading}
      isError={Boolean(loadError)}
      errorMessage={loadError || 'Assigned memberships could not be loaded.'}
      emptyTitle="No active assigned memberships"
      emptyMessage="Active memberships linked to your assigned bookings will appear here."
      listKeyExtractor={item => item.membership._id || ''}
      renderListItem={({item}) => {
        const carOwner =
          typeof item.car === 'object' && item.car ? item.car.ownerName : '';
        const customerName =
          relationLabel(item.customer) || carOwner || 'Customer unavailable';
        const plan =
          item.membership.planNameSnapshot ||
          relationLabel(item.membership.planId) ||
          'Membership plan';

        return (
          <Card style={styles.membershipCard}>
            <Text style={styles.planName}>{plan}</Text>
            <Text style={styles.customerName}>{customerName}</Text>
            <Text style={styles.vehicle}>{carLabel(item.car)}</Text>
            <View style={styles.details}>
              <View style={styles.detail}>
                <Text style={styles.label}>Start date</Text>
                <Text style={styles.value}>
                  {dateLabel(item.membership.startDate)}
                </Text>
              </View>
              <View style={styles.detail}>
                <Text style={styles.label}>End date</Text>
                <Text style={styles.value}>
                  {dateLabel(item.membership.endDate)}
                </Text>
              </View>
            </View>
            <View style={styles.status}>
              <Text style={styles.statusText}>
                {item.membership.status} · {item.membership.paymentStatus}
              </Text>
            </View>
          </Card>
        );
      }}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => setRefreshVersion(current => current + 1)}
          tintColor={colors.primary}
        />
      }>
      <View style={styles.header}>
        <Text style={styles.title}>Active memberships</Text>
        <Text style={styles.subtitle}>
          Only memberships linked to bookings assigned to you are shown.
        </Text>
        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryCount}>{memberships.length}</Text>
            <Text style={styles.summaryLabel}>Active memberships</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryCount}>{activeCarCount}</Text>
            <Text style={styles.summaryLabel}>Customer cars</Text>
          </View>
        </View>
      </View>
    </Page>
  );
};

const styles = StyleSheet.create({
  header: {gap: 8, paddingBottom: 8},
  title: {fontSize: 22, fontWeight: '800', color: colors.ink},
  subtitle: {fontSize: 13, lineHeight: 19, color: colors.muted},
  summary: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  summaryItem: {
    flex: 1,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryCount: {fontSize: 21, fontWeight: '800', color: colors.primary},
  summaryLabel: {marginTop: 3, fontSize: 11, color: colors.muted},
  membershipCard: {gap: 7},
  planName: {fontSize: 16, fontWeight: '800', color: colors.ink},
  customerName: {fontSize: 13, fontWeight: '700', color: colors.ink},
  vehicle: {fontSize: 12, color: colors.muted},
  details: {
    flexDirection: 'row',
    gap: 16,
    paddingTop: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  detail: {flex: 1},
  label: {fontSize: 10, color: colors.muted},
  value: {marginTop: 3, fontSize: 12, fontWeight: '600', color: colors.ink},
  status: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  statusText: {fontSize: 10, fontWeight: '700', color: colors.primaryDark},
});

export default WorkerMembershipsScreen;
