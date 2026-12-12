import React from 'react';
import {StyleSheet,  } from 'react-native';
import { ThemedText as Text, ThemedView as View } from '../../components/mobile/themed';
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

  return (
    <Page contentStyle={styles.page}>
      <Text style={styles.eyebrow}>COMPANY</Text>
      <Text style={styles.title}>{company.name}</Text>
      <Text style={styles.description}>
        This is the registered company linked to your account. Your available
        modules and workspace data are scoped to this company.
      </Text>
      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Registered company details</Text>
        <Detail label="Company name" value={company.name} />
        <Detail label="Email" value={company.email} />
        <Detail label="Phone" value={company.phone} />
        <Detail label="Address" value={address} />
        <Detail
          label="Registered on"
          value={
            company.createdAt
              ? new Date(company.createdAt).toLocaleDateString()
              : undefined
          }
        />
        <Detail
          label="Account status"
          value={company.status === 'ACTIVE' ? 'Active' : 'Inactive'}
        />
        <Detail label="Company ID" value={company._id} />
      </Card>
    </Page>
  );
};

const Detail = ({label, value}: {label: string; value?: string}) => (
  <View style={styles.detail}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.value}>{value?.trim() || 'Not provided'}</Text>
  </View>
);

const styles = StyleSheet.create({
  page: {paddingBottom: 32},
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {color: '#172B3A', fontSize: 25, fontWeight: '800', marginTop: 5},
  description: {color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 8},
  card: {gap: 16, marginTop: 20, padding: 18},
  cardTitle: {color: '#172B3A', fontSize: 17, fontWeight: '800'},
  detail: {borderTopColor: '#E2EAF0', borderTopWidth: 1, paddingTop: 12},
  label: {color: colors.muted, fontSize: 12, fontWeight: '600'},
  value: {color: '#172B3A', fontSize: 15, fontWeight: '600', marginTop: 4},
});

export default CompanyDetailsScreen;
