import React, {useEffect, useState} from 'react';
import {RefreshControl, StyleSheet} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import {ThemedText as Text, ThemedView as View} from '../../components/mobile/themed';
import {
  Card,
  colors,
  Page,
  PageTitle,
  SegmentedTabs,
  showGlobalError,
} from '../../components/mobile/ui';
import RemoteImage from '../../components/mobile/RemoteImage';
import {useMobileSettings} from '../../settings/mobile-settings';
import {
  CustomerPromotion,
  useGetCustomerPromotionsQuery,
} from '../../store/customer.api';

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const CustomerOffersScreen = () => {
  const {palette} = useMobileSettings();
  const [activeTab, setActiveTab] = useState<'offers' | 'ads'>('offers');
  const promotionsQuery = useGetCustomerPromotionsQuery();
  const promotions = promotionsQuery.data?.data ?? [];
  const filteredPromotions = promotions.filter(promotion =>
    activeTab === 'ads'
      ? promotion.kind === 'Advertisement'
      : promotion.kind !== 'Advertisement',
  );

  useEffect(() => {
    if (promotionsQuery.isError) {
      showGlobalError('Offers and advertisements could not be loaded. Please try again.');
    }
  }, [promotionsQuery.isError]);

  return (
    <Page
      listData={filteredPromotions}
      isLoading={promotionsQuery.isLoading}
      emptyTitle={
        promotionsQuery.isError
          ? 'Promotions unavailable'
          : activeTab === 'ads'
            ? 'No active ads'
            : 'No active offers'
      }
      emptyMessage={
        promotionsQuery.isError
          ? 'Pull down to try again.'
          : activeTab === 'ads'
            ? 'New ads will appear here when available.'
            : 'New offers will appear here when available.'
      }
      listKeyExtractor={item => item._id}
      renderListItem={({item}) => (
        <PromotionCard promotion={item} />
      )}
      refreshControl={
        <RefreshControl
          refreshing={promotionsQuery.isFetching}
          onRefresh={async () => {
            await promotionsQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <PageTitle
        title="Offers & Ads"
        subtitle="Promotions currently available to your account."
      />
      <SegmentedTabs
        active={activeTab}
        tabs={[
          {value: 'offers', label: 'Offers', icon: 'tag'},
          {value: 'ads', label: 'Ads', icon: 'volume-2'},
        ]}
        onChange={value => {
          if (value === 'offers' || value === 'ads') {
            setActiveTab(value);
          }
        }}
      />
      {filteredPromotions.length > 0 ? (
        <View style={[styles.countBadge, {backgroundColor: palette.paleBlue}]}>
          <Feather name="tag" size={14} color={palette.primary} />
          <Text style={[styles.countText, {color: palette.primaryDark}]}>
            {filteredPromotions.length} active{' '}
            {activeTab === 'ads' ? 'ad' : 'offer'}
            {filteredPromotions.length === 1 ? '' : 's'}
          </Text>
        </View>
      ) : null}
    </Page>
  );
};

const PromotionCard = ({promotion}: {promotion: CustomerPromotion}) => {
  const {palette} = useMobileSettings();
  const planName =
    typeof promotion.planId === 'object' ? promotion.planId?.name : undefined;
  const discount =
    promotion.discountType && promotion.discountValue !== undefined
      ? `${promotion.discountType === 'Percentage' ? `${promotion.discountValue}%` : `₹${promotion.discountValue}`} off`
      : undefined;

  return (
    <Card style={styles.promotionCard}>
      {promotion.imageUrl ? (
        <RemoteImage
          source={{uri: promotion.imageUrl}}
          style={styles.promotionImage}
        />
      ) : null}
      <View style={styles.cardHeading}>
        <View style={styles.titleCopy}>
          <Text style={[styles.promotionType, {color: palette.primary}]}>
            {promotion.kind === 'Advertisement' ? 'ADVERTISEMENT' : 'OFFER'}
          </Text>
          <Text style={[styles.promotionTitle, {color: palette.ink}]}>
            {promotion.title}
          </Text>
        </View>
        {discount ? (
          <View style={[styles.discountBadge, {backgroundColor: palette.paleBlue}]}>
            <Text style={[styles.discountText, {color: palette.primaryDark}]}>
              {discount}
            </Text>
          </View>
        ) : null}
      </View>
      {promotion.description ? (
        <Text style={[styles.description, {color: palette.muted}]}>
          {promotion.description}
        </Text>
      ) : null}
      {planName ? (
        <View style={styles.detailRow}>
          <Feather name="award" size={15} color={palette.primary} />
          <Text style={[styles.detailText, {color: palette.ink}]}>
            {planName}
          </Text>
        </View>
      ) : null}
      <View style={styles.detailRow}>
        <Feather name="calendar" size={15} color={palette.muted} />
        <Text style={[styles.dateText, {color: palette.muted}]}>
          {formatDate(promotion.startDate)} – {formatDate(promotion.endDate)}
        </Text>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  countBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  countText: {fontSize: 12, fontWeight: '800'},
  promotionCard: {gap: 12},
  promotionImage: {
    width: '100%',
    height: 190,
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleCopy: {flex: 1, gap: 6},
  promotionType: {fontSize: 10, fontWeight: '900', letterSpacing: 0.9},
  promotionTitle: {fontSize: 18, fontWeight: '800', lineHeight: 24},
  discountBadge: {paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8},
  discountText: {fontSize: 12, fontWeight: '800'},
  description: {fontSize: 14, lineHeight: 22},
  detailRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  detailText: {fontSize: 14, fontWeight: '700'},
  dateText: {fontSize: 12, fontWeight: '600'},
});

export default CustomerOffersScreen;
