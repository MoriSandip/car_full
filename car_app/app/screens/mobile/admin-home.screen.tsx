import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  InfoMessage,
  LoadingSkeleton,
  Page,
  PageTitle,
} from '../../components/mobile/ui';
import {useAppSelector} from '../../store/hooks';
import {
  canViewAdminModule,
  useGetMyAdminAccessQuery,
} from '../../store/admin.api';
import type {StackScreenProps} from '@react-navigation/stack';
import type {NavigatorParamList} from '../../navigators/navigation-route';

type Props = StackScreenProps<NavigatorParamList, 'AdminDashboard'>;

const AdminHomeScreen = ({navigation}: Props) => {
  const user = useAppSelector(state => state.auth.user);
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const availableModules = [
    {
      title: 'Inventory',
      description: 'Manage stock, suppliers, purchase orders and ledger.',
      icon: 'package',
      route: 'AdminInventory' as const,
      visible: canViewAdminModule(access, 'inventory'),
    },
    {
      title: 'Complaints & Support',
      description: 'Review customer tickets, reply and update their status.',
      icon: 'life-buoy',
      route: 'AdminComplaints' as const,
      visible: canViewAdminModule(access, 'support'),
    },
    {
      title: 'Worker ratings',
      description: 'Review customer ratings and feedback for workers.',
      icon: 'star',
      route: 'AdminWorkerRatings' as const,
      visible: canViewAdminModule(access, 'workers'),
    },
  ].filter(item => item.visible);

  return (
    <Page>
      <PageTitle
        title={`Hello ${user?.name || 'Administrator'}`}
        subtitle="Your mobile admin workspace."
      />
      {accessQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
      {accessQuery.isError ? (
        <InfoMessage
          text="Administrator access could not be loaded. Retry before opening a module."
          variant="error"
        />
      ) : null}
      {accessQuery.isError ? (
        <ActionButton
          title="Retry access check"
          variant="secondary"
          onPress={() => accessQuery.refetch()}
        />
      ) : null}
      {!accessQuery.isLoading && !accessQuery.isError && !availableModules.length ? (
        <Card style={styles.emptyCard}>
          <Feather name="shield" size={25} color={colors.muted} />
          <Text style={styles.emptyTitle}>No mobile modules enabled</Text>
          <Text style={styles.copy}>
            Your administrator role does not currently have mobile access to
            Inventory or Complaints & Support.
          </Text>
        </Card>
      ) : null}
      {availableModules.map(item => (
        <Pressable
          key={item.route}
          accessibilityRole="button"
          onPress={() => navigation.navigate(item.route)}
          style={({pressed}) => [pressed && styles.pressed]}>
          <Card style={styles.moduleCard}>
            <View style={styles.moduleIcon}>
              <Feather name={item.icon} size={19} color={colors.primary} />
            </View>
            <View style={styles.moduleCopy}>
              <Text style={styles.moduleTitle}>{item.title}</Text>
              <Text style={styles.copy}>{item.description}</Text>
            </View>
            <Feather name="chevron-right" size={19} color={colors.muted} />
          </Card>
        </Pressable>
      ))}
    </Page>
  );
};

const styles = StyleSheet.create({
  emptyCard: {alignItems: 'center', gap: 10, paddingVertical: 24},
  emptyTitle: {fontSize: 16, fontWeight: '800', color: colors.ink},
  copy: {fontSize: 12, lineHeight: 18, color: colors.muted},
  moduleCard: {flexDirection: 'row', alignItems: 'center', gap: 12},
  moduleIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.paleBlue,
  },
  moduleCopy: {flex: 1, gap: 4},
  moduleTitle: {fontSize: 14, fontWeight: '800', color: colors.ink},
  pressed: {opacity: 0.75},
});

export default AdminHomeScreen;
