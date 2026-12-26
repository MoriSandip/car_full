import React, {useEffect, useState} from 'react';
import {ScrollView, StyleSheet} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import RemoteImage from '../../components/mobile/RemoteImage';
import Feather from 'react-native-vector-icons/Feather';
import {BottomSheet} from '../../components/bottomSheet/BottomSheet';
import {
  ActionButton,
  Card,
  colors,
  InfoMessage,
  LoadingSkeleton,
  Page,
  PageTitle,
  TextField,
} from '../../components/mobile/ui';
import {
  useGetCustomerProfileQuery,
  useUpdateCustomerProfileMutation,
  useDeleteCustomerAccountMutation,
} from '../../store/customer.api';
import {
  useGetWorkerProfileQuery,
  useUpdateWorkerProfileMutation,
} from '../../store/worker.api';
import {logout} from '../../store/store';
import {useAppSelector} from '../../store/hooks';
import {NavigationProp, useNavigation} from '@react-navigation/native';
import {NavigatorParamList} from '../../navigators/navigation-route';
import {useLogoutMutation} from '../../store/auth.api';
import {requestApiConfirmation} from '../../store/request-ui';
import {useLoadingPress} from '../../components/mobile/use-loading-press';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';

const ProfileScreen = () => {
  const navigation =
    useNavigation<NavigationProp<NavigatorParamList>>();
  const [logoutMutation] = useLogoutMutation();
  const [editing, setEditing] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [editError, setEditError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({
    name: '',
    email: '',
    phone: '',
  });
  const [draft, setDraft] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
  });
  const user = useAppSelector(state => state.auth.user);
  const isWorker = user?.role === 'WORKER';
  const customerQuery = useGetCustomerProfileQuery(undefined, {skip: isWorker});
  const workerQuery = useGetWorkerProfileQuery(undefined, {skip: !isWorker});
  const [updateCustomerProfile, customerUpdate] =
    useUpdateCustomerProfileMutation();
  const [deleteCustomerAccount, deleteCustomerState] =
    useDeleteCustomerAccountMutation();
  const [updateWorkerProfile, workerUpdate] =
    useUpdateWorkerProfileMutation();
  const profile = isWorker ? workerQuery.data?.data : customerQuery.data?.data;
  const isLoading = isWorker ? workerQuery.isLoading : customerQuery.isLoading;
  const isError = isWorker ? workerQuery.isError : customerQuery.isError;
  const isFetching = isWorker
    ? workerQuery.isFetching
    : customerQuery.isFetching;
  const refetch = isWorker ? workerQuery.refetch : customerQuery.refetch;
  const name = profile?.name || user?.name || 'CarWash user';
  const email = profile?.email || user?.email || 'Not added';
  const phone = profile?.phone || user?.phone || 'Not added';
  const status = profile?.status || user?.status || 'Unknown';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');
  const isStatusActive = ['active', 'approved'].includes(status.toLowerCase());
  const isSaving = customerUpdate.isLoading || workerUpdate.isLoading;

  const handleLogout = async () => {
    const confirmed = await requestApiConfirmation('logout');
    if (!confirmed) return;
    try {
      await logoutMutation().unwrap();
    } finally {
      await logout();
    }
  };

  const handleDeleteAccount = async () => {
    if (isWorker) return;
    try {
      await deleteCustomerAccount().unwrap();
      setDeleteVisible(false);
      await logout();
    } catch (error) {
      setEditError(
        error && typeof error === 'object' && 'data' in error
          ? String((error as {data?: {message?: string}}).data?.message || 'Could not delete your account.')
          : 'Could not delete your account.',
      );
    }
  };

  const changePassword = async () => {
    setEditError('');
    if (!passwords.currentPassword) {
      setEditError('Enter your current password.');
      return;
    }
    if (passwords.newPassword.length < 8) {
      setEditError('New password must be at least 8 characters.');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setEditError('Confirm password must match the new password.');
      return;
    }
    try {
      if (isWorker) {
        await updateWorkerProfile(passwords).unwrap();
      } else {
        await updateCustomerProfile(passwords).unwrap();
      }
      setPasswordVisible(false);
      setPasswords({currentPassword: '', newPassword: '', confirmPassword: ''});
    } catch (error) {
      const value = error as {data?: {message?: string}; message?: string};
      setEditError(value.data?.message || value.message || 'Password could not be changed.');
    }
  };

  useEffect(() => {
    if (!profile) return;
    setDraft({
      name: profile.name ?? '',
      email: profile.email ?? '',
      phone: profile.phone ?? '',
      address: profile.address ?? '',
    });
  }, [profile]);

  const saveProfile = async () => {
    setEditError('');
    const payload = {
      name: draft.name.trim(),
      email: draft.email.trim(),
      phone: draft.phone.trim(),
      address: draft.address.trim(),
    };
    const nextFieldErrors = {
      name: payload.name ? '' : 'Enter your name.',
      email: payload.email.includes('@') ? '' : 'Enter a valid email address.',
      phone:
        payload.phone.length >= 10 ? '' : 'Enter a valid phone number.',
    };
    setFieldErrors(nextFieldErrors);
    if (Object.values(nextFieldErrors).some(Boolean)) {
      return;
    }
    try {
      if (isWorker) {
        await updateWorkerProfile(payload).unwrap();
      } else {
        await updateCustomerProfile(payload).unwrap();
      }
      closeEdit();
    } catch (error) {
      const value = error as {data?: {message?: string}; message?: string};
      setEditError(value.data?.message || value.message || 'Profile could not be updated.');
    }
  };
  const closeEdit = () => {
    setEditing(false);
    setDraft({name: '', email: '', phone: '', address: ''});
    setFieldErrors({name: '', email: '', phone: ''});
    setEditError('');
  };

  const formatDate = (value?: string) => {
    if (!value) return 'Not available';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Not available'
      : date.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        });
  };

  return (
    <Page contentStyle={styles.page}>
      
      <View style={styles.profileHero}>
        <View style={styles.heroTop}>
          <View style={styles.identityGroup}>
            {profile?.imageUrl ? (
              <RemoteImage
                source={{uri: profile.imageUrl}}
                style={styles.avatar}
                accessibilityLabel={`${name} profile photo`}
              />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials || 'CW'}</Text>
              </View>
            )}
            <View style={styles.identityCopy}>
              <Text style={styles.name} numberOfLines={2}>
                {name}
              </Text>
              <Text style={styles.email} numberOfLines={1}>
                {email}
              </Text>
              <View style={styles.roleBadge}>
                <Feather
                  name={isWorker ? 'briefcase' : 'user'}
                  size={12}
                  color={colors.white}
                />
                <Text style={styles.roleBadgeText}>
                  {isWorker ? 'WORKER' : 'CUSTOMER'}
                </Text>
              </View>
            </View>
          </View>
          {!editing ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              onPress={() => {
                setEditError('');
                setFieldErrors({name: '', email: '', phone: ''});
                setDraft({
                  name: profile?.name ?? user?.name ?? '',
                  email: profile?.email ?? user?.email ?? '',
                  phone: profile?.phone ?? user?.phone ?? '',
                  address: profile?.address ?? user?.address ?? '',
                });
                setEditing(true);
              }}
              activeOpacity={0.78}
              style={styles.editIconButton}>
              <Feather name="edit-2" size={17} color={colors.white} />
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.heroFooter}>
          <View style={styles.statusIndicator}>
            <View
              style={[
                styles.statusDot,
                isStatusActive ? styles.statusDotActive : styles.statusDotOther,
              ]}
            />
            <Text style={styles.statusLabel}>
              {status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()}
            </Text>
          </View>
          <View style={styles.joinedMeta}>
            <Feather name="calendar" size={13} color="rgba(255,255,255,0.72)" />
            <Text style={styles.statusCaption}>
              Since {formatDate(profile?.createdAt)}
            </Text>
          </View>
        </View>
      </View>

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : isError ? (
        <InfoMessage
          text="Could not load your profile. Please refresh and try again."
          variant="error"
        />
      ) : (
        <>
          <ProfileSection
            title="Personal information"
            subtitle="Contact details and account identity"
          >
            <ProfileRow icon="mail" label="Email address" value={email} />
            <ProfileRow icon="phone" label="Phone number" value={phone} />
            {profile?.address || user?.address ? (
              <ProfileRow
                icon="map-pin"
                label="Address"
                value={profile?.address || user?.address || ''}
              />
            ) : null}
            {isWorker && profile?._id ? (
              <ProfileRow icon="hash" label="Worker ID" value={profile._id} />
            ) : null}
          </ProfileSection>

          <ProfileSection
            title="Account activity"
            subtitle="A quick look at your profile timeline"
          >
            <ProfileRow
              icon="calendar"
              label="Member since"
              value={formatDate(profile?.createdAt)}
            />
            <ProfileRow
              icon="refresh-cw"
              label="Last updated"
              value={formatDate(profile?.updatedAt)}
            />
          </ProfileSection>
        </>
      )}

      {editing ? (
        <BottomSheet
          visible={editing}
          setVisible={closeEdit}>
          <ScrollView
            style={styles.editSheetScroll}
            contentContainerStyle={styles.editCard}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}>
            <View style={styles.editHeading}>
              <View style={styles.sectionIcon}>
                <Feather name="user-check" size={18} color={colors.primary} />
              </View>
              <View style={styles.editHeadingCopy}>
                <Text style={styles.sectionTitle}>
                  Edit personal information
                </Text>
                <Text style={styles.sectionSubtitle}>
                  Keep your contact details current.
                </Text>
              </View>
            </View>
            <TextField
              accessibilityLabel="Name"
              placeholder="Name"
              value={draft.name}
              onChangeText={value => {
                setDraft(old => ({...old, name: value}));
                setFieldErrors(old => ({...old, name: ''}));
              }}
              autoCapitalize="words"
              invalid={Boolean(fieldErrors.name)}
              error={fieldErrors.name}
            />
            <TextField
              accessibilityLabel="Email"
              placeholder="Email"
              value={draft.email}
              onChangeText={value => {
                setDraft(old => ({...old, email: value}));
                setFieldErrors(old => ({...old, email: ''}));
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              invalid={Boolean(fieldErrors.email)}
              error={fieldErrors.email}
            />
            <TextField
              accessibilityLabel="Phone"
              placeholder="Phone"
              value={draft.phone}
              onChangeText={value => {
                setDraft(old => ({...old, phone: value}));
                setFieldErrors(old => ({...old, phone: ''}));
              }}
              keyboardType="phone-pad"
              invalid={Boolean(fieldErrors.phone)}
              error={fieldErrors.phone}
            />
            <TextField
              accessibilityLabel="Address"
              placeholder="Address"
              value={draft.address}
              onChangeText={value => setDraft(old => ({...old, address: value}))}
            />
            {editError ? (
              <InfoMessage text={editError} variant="error" />
            ) : null}
            <View style={styles.editActions}>
              <ActionButton
                title="Cancel"
                variant="secondary"
                onPress={closeEdit}
                disabled={isSaving}
                style={styles.formAction}
              />
              <ActionButton
                title={isSaving ? 'Saving…' : 'Save profile'}
                onPress={saveProfile}
                disabled={isSaving}
                style={styles.formAction}
              />
            </View>
          </ScrollView>
        </BottomSheet>
      ) : null}

      <BottomSheet visible={passwordVisible} setVisible={setPasswordVisible}>
        <View style={styles.deleteSheetContent}>
          <Text style={styles.deleteSheetTitle}>Change password</Text>
          <TextField
            accessibilityLabel="Current password"
            placeholder="Current password"
            value={passwords.currentPassword}
            onChangeText={value => setPasswords(old => ({...old, currentPassword: value}))}
            secureTextEntry
          />
          <TextField
            accessibilityLabel="New password"
            placeholder="New password"
            value={passwords.newPassword}
            onChangeText={value => setPasswords(old => ({...old, newPassword: value}))}
            secureTextEntry
          />
          <TextField
            accessibilityLabel="Confirm new password"
            placeholder="Confirm new password"
            value={passwords.confirmPassword}
            onChangeText={value => setPasswords(old => ({...old, confirmPassword: value}))}
            secureTextEntry
          />
          {editError ? <InfoMessage text={editError} variant="error" /> : null}
          <View style={styles.editActions}>
            <ActionButton
              title="Cancel"
              variant="secondary"
              onPress={() => {
                setEditError('');
                setPasswordVisible(false);
              }}
              style={styles.formAction}
            />
            <ActionButton
              title={isSaving ? 'Changing...' : 'Change password'}
              onPress={changePassword}
              disabled={isSaving}
              style={styles.formAction}
            />
          </View>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={!isWorker && deleteVisible}
        setVisible={setDeleteVisible}
      >
        <View style={styles.deleteSheetContent}>
          <Text style={styles.deleteSheetTitle}>Delete account?</Text>
          <Text style={styles.deleteSheetDescription}>
            This will deactivate your account and preserve your historical bookings,
            memberships and payment records.
          </Text>
          {editError ? <InfoMessage text={editError} variant="error" /> : null}
          <View style={styles.editActions}>
            <ActionButton
              title="Cancel"
              onPress={() => {
                setEditError('');
                setDeleteVisible(false);
              }}
              variant="secondary"
              style={styles.formAction}
            />
            <ActionButton
              title={deleteCustomerState.isLoading ? 'Deleting...' : 'Delete account'}
              onPress={handleDeleteAccount}
              disabled={deleteCustomerState.isLoading}
              variant="danger"
              style={styles.formAction}
            />
          </View>
        </View>
      </BottomSheet>

      <ProfileSection
        title="Account"
        subtitle="Settings, profile refresh and sign-out">
           <ProfileActionRow
            icon="settings"
            title="App settings"
            description="Language, appearance and preferences"
            onPress={() => navigation.navigate('Settings')}
            divider
          />
          <ProfileActionRow
            icon="refresh-cw"
            title={isFetching ? 'Refreshing profile' : 'Refresh profile'}
            description={
              isFetching
                ? 'Getting your latest details...'
                : 'Sync your latest account details'
            }
            onPress={() => refetch()}
            disabled={isFetching}
            divider
          />
          <ProfileActionRow
            icon="lock"
            title="Change password"
            description="Update the password used to sign in"
            onPress={() => {
              setEditError('');
              setPasswords({currentPassword: '', newPassword: '', confirmPassword: ''});
              setPasswordVisible(true);
            }}
            divider
          />
          {!isWorker ? (
            <ProfileActionRow
              icon="trash-2"
              title="Delete account"
              description="Deactivate this account and preserve historical records"
              onPress={() => {
                setEditError('');
                setDeleteVisible(true);
              }}
              danger
              divider
            />
          ) : null}
          <ProfileActionRow
            icon="log-out"
            title="Sign out"
            description="Sign out of your account on this device"
            onPress={handleLogout}
            danger
          />
       </ProfileSection>
    </Page>
  );
};

const ProfileSection = ({
  title,
  subtitle,
  children,
}: React.PropsWithChildren<{title: string; subtitle: string}>) => (
  <View style={styles.section}>
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionSubtitle}>{subtitle}</Text>
    </View>
    <Card style={styles.detailsCard}>{children}</Card>
  </View>
);

const ProfileRow = ({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: string;
}) => (
  <View style={styles.detailRow}>
    <View style={styles.detailIcon}>
      <Feather name={icon} size={16} color={colors.primary} />
    </View>
    <View style={styles.detailCopy}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  </View>
);

const ProfileActionRow = ({
  icon,
  title,
  description,
  onPress,
  danger = false,
  disabled = false,
  divider = false,
}: {
  icon: string;
  title: string;
  description: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
}) => {
  const action = useLoadingPress(onPress, false, disabled);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{
        disabled: action.isDisabled,
        busy: action.isLoading,
      }}
      onPress={action.onPress}
      disabled={action.isDisabled}
      activeOpacity={0.78}
      style={[
        styles.profileActionRow,
        divider && styles.profileActionDivider,
        action.isDisabled && styles.buttonDisabled,
      ]}>
      <View
        style={[
          styles.actionIcon,
          {backgroundColor: danger ? colors.dangerSoft : colors.paleBlue},
        ]}>
        <Feather
          name={icon}
          size={18}
          color={danger ? colors.danger : colors.primary}
        />
      </View>
      <View style={styles.actionCopy}>
        <Text
          style={[
            styles.actionTitle,
            danger && styles.actionTitleDanger,
          ]}>
          {title}
        </Text>
        <Text style={styles.actionDescription}>{description}</Text>
      </View>
      {action.isLoading ? (
        <MotionAwareActivityIndicator
          color={danger ? colors.danger : colors.muted}
        />
      ) : (
        <Feather
          name="chevron-right"
          size={18}
          color={danger ? colors.danger : colors.muted}
        />
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  page: {paddingTop: 16, gap: 18},
  editSheetScroll: {
    flexGrow: 0,
    maxHeight: '100%',
    backgroundColor: colors.surface,
  },
  editCard: {
    gap: 14,
    padding: 18,
    paddingBottom: 24,
    backgroundColor: colors.surface,
  },
  editHeading: {flexDirection: 'row', alignItems: 'center', gap: 12},
  editHeadingCopy: {flex: 1, gap: 4},
  sectionIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  editActions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 10},
  deleteSheetContent: {gap: 12, padding: 20, paddingBottom: 28},
  deleteSheetTitle: {fontSize: 18, fontWeight: '800', color: colors.ink},
  deleteSheetDescription: {fontSize: 13, lineHeight: 20, color: colors.muted},
  formAction: {flex: 1},
  profileHero: {
    overflow: 'hidden',
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.primaryDark,
    gap: 18,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  identityGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  identityCopy: {flex: 1, minWidth: 0, gap: 4},
  editIconButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  avatar: {
    width: 70,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  avatarText: {fontSize: 22, fontWeight: '800', color: colors.white},
  roleBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.white,
  },
  name: {fontSize: 20, fontWeight: '800', color: colors.white},
  email: {fontSize: 14, color: 'rgba(255,255,255,0.76)'},
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.28)',
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  statusDot: {width: 8, height: 8, borderRadius: 4},
  statusDotActive: {backgroundColor: '#74E3B1'},
  statusDotOther: {backgroundColor: '#F6C66A'},
  statusLabel: {fontSize: 14, fontWeight: '700', color: colors.white},
  joinedMeta: {flexDirection: 'row', alignItems: 'center', gap: 6},
  statusCaption: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.64)',
  },
  section: {gap: 10},
  sectionHeading: {gap: 4},
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  sectionSubtitle: {fontSize: 12, lineHeight: 18, color: colors.muted},
  detailsCard: {
    paddingHorizontal: 16,
    gap: 0,
  },
  detailRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  detailCopy: {flex: 1, minWidth: 0, gap: 4},
  detailLabel: {fontSize: 12, fontWeight: '600', color: colors.muted},
  detailValue: {fontSize: 14, fontWeight: '700', color: colors.ink},
  accountActions: {  paddingVertical: 4, gap: 0},
  profileActionRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  profileActionDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  actionIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  actionCopy: {flex: 1, gap: 4},
  actionTitle: {fontSize: 14, fontWeight: '700', color: colors.ink},
  actionTitleDanger: {color: colors.danger},
  actionDescription: {fontSize: 12, lineHeight: 16, color: colors.muted},
  buttonDisabled: {opacity: 0.55},
});

export default ProfileScreen;
