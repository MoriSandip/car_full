import React from 'react';
import {StyleSheet} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import {ThemedText as Text, ThemedView as View} from '../../components/mobile/themed';
import {
  ActionButton,
  Card,
  colors,
  InfoMessage,
  LoadingSkeleton,
  Page,
} from '../../components/mobile/ui';
import {useGetMyCompanyDetailsQuery} from '../../store/company.api';

const CompanyDetailsScreen = () => {
  const {data, isLoading, isError, refetch} = useGetMyCompanyDetailsQuery();
  const company = data?.data;

  if (isLoading) {
    return (
      <Page>
        <LoadingSkeleton rows={5} />
      </Page>
    );
  }

  if (isError || !company) {
    return (
      <Page>
        <InfoMessage
          text="Company details could not be loaded."
          variant="error"
        />
        <ActionButton
          title="Try again"
          variant="secondary"
          onPress={() => refetch()}
        />
      </Page>
    );
  }

  const address = [company.address, company.city, company.state, company.pincode]
    .filter(Boolean)
    .join(', ');
  const isActive = company.status === 'ACTIVE';

  return (
    <Page contentStyle={styles.page}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.companyIcon}>
            <Feather name="briefcase" size={22} color={colors.white} />
          </View>
          <View
            style={[
              styles.statusBadge,
              isActive ? styles.statusActive : styles.statusInactive,
            ]}>
            <View
              style={[
                styles.statusDot,
                isActive ? styles.statusDotActive : styles.statusDotInactive,
              ]}
            />
            <Text
              style={[
                styles.statusText,
                isActive ? styles.statusTextActive : styles.statusTextInactive,
              ]}>
              {isActive ? 'Active' : 'Inactive'}
            </Text>
          </View>
        </View>
        <Text style={styles.eyebrow}>YOUR WORKSPACE</Text>
        <Text style={styles.title}>{company.name}</Text>
        <Text style={styles.description}>
          Your account, available modules and workspace data are connected to
          this registered company.
        </Text>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Company information</Text>
        <Text style={styles.sectionSubtitle}>
          Registered details linked to your account
        </Text>
      </View>
      <Card style={styles.detailsCard}>
        <Detail icon="briefcase" label="Company name" value={company.name} />
        <Detail icon="mail" label="Email" value={company.email} />
        <Detail icon="phone" label="Phone" value={company.phone} />
        <Detail icon="map-pin" label="Registered address" value={address} />
        <Detail
          icon="calendar"
          label="Registered on"
          value={
            company.createdAt
              ? new Date(company.createdAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : undefined
          }
        />
        <Detail
          icon="shield"
          label="Account status"
          value={isActive ? 'Active' : 'Inactive'}
        />
        <Detail icon="hash" label="Company ID" value={company._id} last />
      </Card>
    </Page>
  );
};

const Detail = ({
  icon,
  label,
  value,
  last,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  value?: string;
  last?: boolean;
}) => (
  <View style={[styles.detail, last && styles.detailLast]}>
    <View style={styles.detailIcon}>
      <Feather name={icon} size={16} color={colors.primary} />
    </View>
    <View style={styles.detailCopy}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value?.trim() || 'Not provided'}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  page: {paddingBottom: 32, gap: 18},
  hero: {
    gap: 10,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  companyIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  statusActive: {backgroundColor: colors.successSoft},
  statusInactive: {backgroundColor: colors.surfaceMuted},
  statusDot: {width: 8, height: 8, borderRadius: 4},
  statusDotActive: {backgroundColor: colors.success},
  statusDotInactive: {backgroundColor: colors.muted},
  statusText: {fontSize: 12, fontWeight: '800'},
  statusTextActive: {color: colors.success},
  statusTextInactive: {color: colors.muted},
  eyebrow: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  title: {color: colors.ink, fontSize: 26, lineHeight: 32, fontWeight: '900'},
  description: {color: colors.muted, fontSize: 14, lineHeight: 20},
  sectionHeading: {gap: 4},
  sectionTitle: {color: colors.ink, fontSize: 20, fontWeight: '900'},
  sectionSubtitle: {color: colors.muted, fontSize: 12, lineHeight: 16},
  detailsCard: {
    gap: 0,
    paddingHorizontal: 16,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLast: {borderBottomWidth: 0},
  detailIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  detailCopy: {flex: 1, gap: 4},
  label: {color: colors.muted, fontSize: 12, fontWeight: '700'},
  value: {color: colors.ink, fontSize: 16, lineHeight: 20, fontWeight: '700'},
});

export default CompanyDetailsScreen;
