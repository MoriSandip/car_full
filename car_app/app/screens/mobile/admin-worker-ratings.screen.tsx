import React, {useMemo, useState} from 'react';
import {Pressable, RefreshControl, StyleSheet, Text, View} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import {
  Card,
  colors,
  DetailsSheet,
  InfoMessage,
  LoadingSkeleton,
  Page,
  PageTitle,
} from '../../components/mobile/ui';
import {
  canViewAdminModule,
  useGetAdminWorkerRatingsQuery,
  useGetAdminWorkersForRatingsQuery,
  useGetMyAdminAccessQuery,
} from '../../store/admin.api';
import type {AdminWorkerRatingSummary} from '../../store/admin.api';

const AdminWorkerRatingsScreen = () => {
  const [selectedWorker, setSelectedWorker] =
    useState<AdminWorkerRatingSummary | null>(null);
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const canView = canViewAdminModule(access, 'workers');
  const workersQuery = useGetAdminWorkersForRatingsQuery(undefined, {
    skip: !canView,
  });
  const ratingsQuery = useGetAdminWorkerRatingsQuery(
    selectedWorker?._id ?? '',
    {skip: !selectedWorker},
  );
  const workers = useMemo(
    () => workersQuery.data?.data ?? [],
    [workersQuery.data],
  );

  if (accessQuery.isLoading) {
    return (
      <Page>
        <PageTitle title="Worker service ratings" />
        <LoadingSkeleton rows={3} />
      </Page>
    );
  }
  if (accessQuery.isError) {
    return (
      <Page>
        <PageTitle title="Worker service ratings" />
        <InfoMessage
          text="Access permissions could not be loaded."
          variant="error"
        />
      </Page>
    );
  }
  if (!canView) {
    return (
      <Page>
        <PageTitle title="Worker service ratings" />
        <InfoMessage
          text="Your role does not have permission to view worker ratings."
          variant="error"
        />
      </Page>
    );
  }

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={workersQuery.isFetching}
          onRefresh={() => {
            workersQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }>
      <PageTitle
        title="Worker service ratings"
        subtitle="Customer feedback from completed services."
      />
      {workersQuery.isLoading ? <LoadingSkeleton rows={4} /> : null}
      {workersQuery.isError ? (
        <InfoMessage
          text="Worker ratings could not be loaded. Pull down to retry."
          variant="error"
        />
      ) : null}
      {workers.map(worker => (
        <Pressable
          key={worker._id}
          accessibilityRole="button"
          accessibilityLabel={`View ${worker.name}'s service ratings`}
          onPress={() => setSelectedWorker(worker)}
          style={({pressed}) => pressed && styles.pressed}>
          <Card style={styles.workerCard}>
            <View style={styles.workerCopy}>
              <Text style={styles.workerName}>{worker.name}</Text>
              <Text style={styles.workerMeta}>
                {worker.status} · {worker.ratingCount} reviews
              </Text>
            </View>
            <View style={styles.rating}>
              <Feather name="star" size={16} color="#FF8F3A" />
              <Text style={styles.ratingValue}>
                {worker.ratingCount
                  ? Number(worker.averageRating).toFixed(1)
                  : '—'}
              </Text>
            </View>
          </Card>
        </Pressable>
      ))}
      {!workers.length && !workersQuery.isLoading && !workersQuery.isError ? (
        <InfoMessage text="No workers are available." />
      ) : null}
      <DetailsSheet
        visible={Boolean(selectedWorker)}
        setVisible={visible => !visible && setSelectedWorker(null)}
        title={`${selectedWorker?.name || 'Worker'} · Ratings`}>
        {ratingsQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
        {ratingsQuery.isError ? (
          <InfoMessage
            text="Could not load service reviews."
            variant="error"
          />
        ) : null}
        {ratingsQuery.data?.data ? (
          <>
            <View style={styles.summary}>
              <Feather name="star" size={20} color="#FF8F3A" />
              <Text style={styles.summaryValue}>
                {Number(ratingsQuery.data.data.averageRating).toFixed(1)} / 5
              </Text>
              <Text style={styles.workerMeta}>
                {ratingsQuery.data.data.ratingCount} reviews
              </Text>
            </View>
            {ratingsQuery.data.data.ratings.map(rating => (
              <Card key={rating._id} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.reviewStars}>
                    {'★'.repeat(rating.rating)}
                    {'☆'.repeat(5 - rating.rating)}
                  </Text>
                  <Text style={styles.reviewDate}>
                    {new Date(rating.createdAt).toLocaleDateString('en-IN')}
                  </Text>
                </View>
                <Text style={styles.workerMeta}>{rating.serviceName}</Text>
                {rating.review ? (
                  <Text style={styles.reviewText}>{rating.review}</Text>
                ) : null}
              </Card>
            ))}
            {!ratingsQuery.data.data.ratings.length ? (
              <Text style={styles.workerMeta}>
                This worker has not received a rating yet.
              </Text>
            ) : null}
          </>
        ) : null}
      </DetailsSheet>
    </Page>
  );
};

const styles = StyleSheet.create({
  workerCard: {flexDirection: 'row', alignItems: 'center', gap: 12},
  workerCopy: {flex: 1, gap: 4},
  workerName: {fontSize: 15, fontWeight: '800', color: colors.ink},
  workerMeta: {fontSize: 12, color: colors.muted},
  rating: {flexDirection: 'row', alignItems: 'center', gap: 5},
  ratingValue: {fontSize: 15, fontWeight: '800', color: colors.ink},
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  summaryValue: {fontSize: 18, fontWeight: '900', color: colors.ink},
  reviewCard: {gap: 5, marginBottom: 10},
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewStars: {color: '#FF8F3A', fontSize: 15},
  reviewDate: {color: colors.muted, fontSize: 11},
  reviewText: {color: colors.ink, fontSize: 13, lineHeight: 19},
  pressed: {opacity: 0.75},
});

export default AdminWorkerRatingsScreen;
