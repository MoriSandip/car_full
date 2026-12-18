import React, { useState } from 'react';
import {
  PermissionsAndroid,
  Platform,
  RefreshControl,
  StyleSheet,


} from 'react-native';
import {
  ThemedText as Text,
  ThemedTouchableOpacity as TouchableOpacity,
  ThemedView as View,
} from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import RemoteImage from '../../components/mobile/RemoteImage';
import { launchCamera } from 'react-native-image-picker';
import Geolocation from '@react-native-community/geolocation';
import {PERMISSIONS, RESULTS, request} from 'react-native-permissions';
import {
  ActionButton,
  Card,
  colors,
  IconActionButton,
  InfoMessage,
  LoadingSkeleton,
  Page,
  PageTitle,
  SegmentedTabs,
  UploadActionButton,
} from '../../components/mobile/ui';
import {
  useGetMyAttendanceQuery,
  useGetMyShiftQuery,
  usePunchAttendanceMutation,
} from '../../store/worker.api';
import {
  describeImageAsset,
  imageDataUrl,
  MAX_IMAGE_UPLOAD_DATA_URL_LENGTH,
  photoPickerOptions,
} from '../../utils/mobile-image';

const errorMessage = (error: unknown) => {
  const value = error as { data?: { message?: string }; message?: string };
  return (
    value.data?.message || value.message || 'Attendance could not be saved.'
  );
};

const formatTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const getCurrentLocation = async () => {
  if (Platform.OS === 'android') {
    const permission = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error(
        permission === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
          ? 'Location permission is blocked. Enable precise location in Settings to record attendance.'
          : 'Allow precise location to record attendance.',
      );
    }
  } else if (Platform.OS === 'ios') {
    const permission = await request(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE);
    if (permission !== RESULTS.GRANTED) {
      throw new Error(
        permission === RESULTS.BLOCKED
          ? 'Location permission is blocked. Enable location access in Settings to record attendance.'
          : 'Allow location access to record attendance.',
      );
    }
  }
  return new Promise<{latitude: number; longitude: number}>(
    (resolve, reject) => {
      Geolocation.getCurrentPosition(
        ({coords, timestamp}) => {
          if (!Number.isFinite(timestamp) || Date.now() - timestamp > 30_000) {
            reject(new Error('GPS returned a stale location. Retry to get a current fix.'));
            return;
          }
          if (!Number.isFinite(coords.accuracy) || coords.accuracy > 100) {
            reject(
              new Error(
                `GPS accuracy is too low (${Math.round(coords.accuracy)} m). Move outdoors and retry.`,
              ),
            );
            return;
          }
          resolve({latitude: coords.latitude, longitude: coords.longitude});
        },
        error =>
          reject(
            new Error(
              error.code === 3
                ? 'GPS location timed out. Move outdoors and try again.'
                : error.code === 1
                  ? 'Location permission was denied. Allow precise location to record attendance.'
                  : 'Location is unavailable. Check that GPS/location services are enabled and try again.',
            ),
          ),
        {enableHighAccuracy: true, maximumAge: 0, timeout: 15_000},
      );
    },
  );
};

const distanceBetweenCoordinatesMeters = (
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number,
) => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLatitude = radians(latitudeB - latitudeA);
  const deltaLongitude = radians(longitudeB - longitudeA);
  const haversine =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(radians(latitudeA)) *
      Math.cos(radians(latitudeB)) *
      Math.sin(deltaLongitude / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(haversine));
};

const WorkerAttendanceScreen = () => {
  const { data, isLoading, isError, refetch, isFetching } =
    useGetMyAttendanceQuery();
  const shiftQuery = useGetMyShiftQuery();
  const [punch, mutation] = usePunchAttendanceMutation();
  const [selfie, setSelfie] = useState('');
  const [selfiePreview, setSelfiePreview] = useState('');
  const [error, setError] = useState('');
  const [locationDistance, setLocationDistance] = useState<number | null>(null);
  const [verifyingLocation, setVerifyingLocation] = useState(false);
  const [attendanceView, setAttendanceView] = useState<'overview' | 'punch'>('overview');
  const attendance = data?.data ?? null;
  const isPunchedIn = Boolean(attendance);
  const isPunchedOut = Boolean(attendance?.punchOutAt);
  const shift = shiftQuery.data?.data;
  const assignedSociety =
    shift?.societyId && typeof shift.societyId === 'object'
      ? shift.societyId
      : null;
  const attendanceRadius = shift?.attendanceRadiusMeters ?? 500;
  const attendanceStatus = isPunchedOut
    ? 'Complete'
    : isPunchedIn
    ? 'Punched in'
    : 'Not punched in';

  const verifyLocation = async () => {
    setError('');
    setLocationDistance(null);
    setVerifyingLocation(true);
    try {
      const current = await getCurrentLocation();
      const latitude = assignedSociety?.latitude;
      const longitude = assignedSociety?.longitude;
      if (
        typeof latitude !== 'number' ||
        typeof longitude !== 'number' ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        throw new Error(
          'The scheduled Society has no registered GPS location. Contact your administrator.',
        );
      }
      const distance = distanceBetweenCoordinatesMeters(
        current.latitude,
        current.longitude,
        latitude,
        longitude,
      );
      setLocationDistance(distance);
      if (distance > attendanceRadius) {
        setError(
          `You are ${Math.round(distance)} m from the assigned Society. Attendance is allowed within ${attendanceRadius} m.`,
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not verify your location.',
      );
    } finally {
      setVerifyingLocation(false);
    }
  };

  const captureSelfie = async () => {
    setError('');
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          setError(
            permission === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
              ? 'Camera permission is blocked. Enable camera access in Settings to capture an attendance photo.'
              : 'Camera permission is required to record attendance.',
          );
          return;
        }
      } else {
        const permission = await request(PERMISSIONS.IOS.CAMERA);
        if (permission !== RESULTS.GRANTED) {
          setError(
            permission === RESULTS.BLOCKED
              ? 'Camera permission is blocked. Enable camera access in Settings to capture an attendance photo.'
              : 'Camera permission is required to record attendance.',
          );
          return;
        }
      }
      const result = await launchCamera({
        ...photoPickerOptions(0.7, 1280),
        cameraType: 'front',
        saveToPhotos: false,
      });
      if (result.didCancel) return;
      if (result.errorCode || result.errorMessage) {
        setError(
          `Camera error (${result.errorCode || 'unknown'}): ${
            result.errorMessage || 'No additional details were returned.'
          }`,
        );
        return;
      }
      const asset = result.assets?.[0];
      if (!asset) {
        setError(describeImageAsset());
        return;
      }
      setSelfie('');
      setSelfiePreview(asset.uri || '');
      const imageData = imageDataUrl(asset);
      if (!asset.uri) {
        setError(
          `Image data is available, but the camera did not return a preview URI. ${describeImageAsset(
            asset,
          )}`,
        );
        return;
      }
      if (imageData.length > MAX_IMAGE_UPLOAD_DATA_URL_LENGTH) {
        setError('Selfie must be 5 MB or smaller.');
        return;
      }
      setSelfie(imageData);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Camera could not be opened.',
      );
    }
  };

  const submitPunch = async () => {
    if (!selfie) {
      if (!selfiePreview) setError('Take a selfie before punching in or out.');
      return;
    }
    setError('');
    try {
      let location: {latitude?: number; longitude?: number} = {};
      const current = await getCurrentLocation();
      const latitude = assignedSociety?.latitude;
      const longitude = assignedSociety?.longitude;
      if (
        typeof latitude !== 'number' ||
        typeof longitude !== 'number' ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        throw new Error(
          'The scheduled Society has no registered GPS location. Contact your administrator.',
        );
      }
      const distance = distanceBetweenCoordinatesMeters(
        current.latitude,
        current.longitude,
        latitude,
        longitude,
      );
      setLocationDistance(distance);
      if (distance > attendanceRadius) {
        throw new Error(
          `You are ${Math.round(distance)} m from the assigned Society. Attendance is allowed within ${attendanceRadius} m.`,
        );
      }
      location = current;
      await punch({
        action: isPunchedIn ? 'out' : 'in',
        selfie,
        ...location,
      }).unwrap();
      setSelfie('');
      setSelfiePreview('');
      await refetch();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={isFetching}
          onRefresh={async () => {
            await Promise.all([refetch(), shiftQuery.refetch()]);
          }}
          tintColor={colors.primary}
        />
      }
    >
     
      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : isError ? (
        <InfoMessage
          text="Could not load attendance. Please refresh."
          variant="error"
        />
      ) : (
        <>
          <SegmentedTabs
            active={attendanceView}
            tabs={[
              {value: 'overview', label: 'Shift', icon: 'calendar'},
              {value: 'punch', label: 'Punch', icon: 'camera'},
            ]}
            onChange={value =>
              setAttendanceView(value as 'overview' | 'punch')
            }
          />
          {attendanceView === 'overview' ? (
            <>
          <Card style={styles.shiftCard}>
            <View style={styles.cardHeading}>
              <View style={styles.cardIcon}>
                <Feather name="calendar" size={16} color={colors.primary} />
              </View>
              <View style={styles.cardHeadingCopy}>
                <Text style={styles.heading}>Today's shift</Text>
                <Text style={styles.copy}>
                  {shiftQuery.data?.data
                    ? `${shiftQuery.data.data.startTime}–${shiftQuery.data.data.endTime} · ${
                        typeof shiftQuery.data.data.societyId === 'object'
                          ? shiftQuery.data.data.societyId.name
                          : 'Scheduled society'
                      }`
                    : shiftQuery.isLoading
                      ? 'Loading scheduled shift…'
                      : shiftQuery.isError
                        ? 'Could not load today’s scheduled shift. Refresh to retry.'
                        : 'No shift scheduled today. Contact your administrator.'}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.attendanceStatus,
                isPunchedOut
                  ? styles.statusComplete
                  : isPunchedIn
                  ? styles.statusPunchedIn
                  : styles.statusNotStarted,
              ]}>
              <Feather
                name={isPunchedOut ? 'check-circle' : isPunchedIn ? 'log-in' : 'clock'}
                size={14}
                color={
                  isPunchedOut
                    ? colors.success
                    : isPunchedIn
                    ? colors.primary
                    : colors.muted
                }
              />
              <Text
                style={[
                  styles.attendanceStatusText,
                  isPunchedOut
                    ? styles.statusTextComplete
                    : isPunchedIn
                    ? styles.statusTextPunchedIn
                    : styles.statusTextNotStarted,
                ]}>
                {attendanceStatus}
              </Text>
            </View>
            <View style={styles.row}>
              <View style={styles.timeValue}>
                <View style={styles.timeLabel}>
                  <Feather name="log-in" size={14} color={colors.primary} />
                  <Text style={styles.label}>In</Text>
                </View>
                <Text style={styles.time}>
                  {formatTime(attendance?.punchInAt)}
                </Text>
                <Text style={styles.timeHint}>
                  {attendance?.punchInAt ? 'Recorded today' : 'Not recorded'}
                </Text>
              </View>
              <View style={styles.timeValue}>
                <View style={styles.timeLabel}>
                  <Feather name="log-out" size={14} color={colors.muted} />
                  <Text style={styles.label}>Out</Text>
                </View>
                <Text style={styles.time}>
                  {formatTime(attendance?.punchOutAt)}
                </Text>
                <Text style={styles.timeHint}>
                  {attendance?.punchOutAt ? 'Recorded today' : 'Not recorded'}
                </Text>
              </View>
            </View>
          </Card>

          {shift ? (
            <View style={styles.locationVerification}>
              <View style={styles.locationCopy}>
                <View style={styles.locationIcon}>
                  <Feather name="map-pin" size={15} color={colors.primary} />
                </View>
                <View style={styles.locationTextGroup}>
                  <Text style={styles.locationTitle}>Worksite location</Text>
                  <Text style={styles.locationDescription}>
                    {locationDistance === null
                      ? `Verify GPS within ${attendanceRadius} metres before punching.`
                      : `You are ${Math.round(locationDistance)} m away · ${attendanceRadius} m limit`}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={
                  verifyingLocation ? 'Verifying location' : 'Verify location'
                }
                disabled={verifyingLocation || mutation.isLoading}
                onPress={verifyLocation}
                style={[
                  styles.verifyButton,
                  (verifyingLocation || mutation.isLoading) &&
                    styles.disabledButton,
                ]}>
                <Feather
                  name={verifyingLocation ? 'loader' : 'crosshair'}
                  size={16}
                  color={colors.primaryDark}
                />
                <Text style={styles.verifyButtonText}>
                  {verifyingLocation ? 'Checking...' : 'Verify'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
            </>
          ) : null}
          {attendanceView === 'punch' ? (
            <>
          <Card style={styles.selfieCard}>
            <View style={styles.cardHeading}>
              <View style={styles.cardIcon}>
                <Feather name="camera" size={16} color={colors.primary} />
              </View>
              <View style={styles.cardHeadingCopy}>
                <Text style={styles.heading}>Attendance selfie</Text>
                <Text style={styles.copy}>
                  Take a fresh selfie for each punch.
                </Text>
              </View>
            </View>
            {selfiePreview || selfie ? (
              <View style={styles.previewContainer}>
                <RemoteImage
                  source={{uri: selfiePreview || selfie}}
                  style={styles.preview}
                  onError={event =>
                    setError(
                      `Selfie was captured, but its preview could not load: ${
                        event.nativeEvent.error || 'Image source is unavailable.'
                      }`,
                    )
                  }
                />
                <IconActionButton
                  accessibilityLabel="Remove selfie"
                  icon="trash-2"
                  variant="danger"
                  onPress={() => {
                    setSelfie('');
                    setSelfiePreview('');
                    setError('');
                  }}
                  style={styles.removePhotoButton}
                />
              </View>
            ) : (
              <View style={styles.selfiePlaceholder}>
                <View style={styles.cameraIcon}>
                  <Feather name="camera" size={22} color={colors.primary} />
                </View>
                <Text style={styles.placeholderTitle}>Selfie required</Text>
                <Text style={styles.copy}>
                  Use the front camera to verify your attendance.
                </Text>
              </View>
            )}
            <UploadActionButton
              title={selfiePreview || selfie ? 'Retake selfie' : 'Take selfie'}
              onPress={captureSelfie}
              variant="secondary"
            />
          </Card>

          {error ? <InfoMessage text={error} variant="error" /> : null}
          {isPunchedOut ? (
            <InfoMessage
              text="Attendance complete for today."
              variant="success"
            />
          ) : (
            <ActionButton
              title={
                mutation.isLoading
                  ? 'Saving attendance...'
                  : isPunchedIn
                  ? 'Punch out'
                  : 'Punch in'
              }
              onPress={submitPunch}
              disabled={
                mutation.isLoading ||
                locationDistance === null ||
                locationDistance > attendanceRadius ||
                (!!selfiePreview && !selfie) ||
                shiftQuery.isLoading ||
                shiftQuery.isError ||
                !shiftQuery.data?.data
              }
              variant={isPunchedIn ? 'danger' : 'primary'}
            />
          )}
            </>
          ) : null}
        </>
      )}
    </Page>
  );
};

const styles = StyleSheet.create({
  shiftCard: {gap: 14, borderRadius: 12, paddingVertical: 16, padding: 12},
  selfieCard: {gap: 13, borderRadius: 12, paddingVertical: 16, padding: 12},
  cardHeading: {flexDirection: 'row', alignItems: 'center', gap: 11},
  cardIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  cardHeadingCopy: {flex: 1, gap: 4},
  heading: {fontSize: 16, fontWeight: '800', color: colors.ink},
  copy: { fontSize: 13, lineHeight: 19, color: colors.muted },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  timeValue: {
    flex: 1,
    gap: 5,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    backgroundColor: colors.surfaceMuted,
  },
  timeLabel: {flexDirection: 'row', alignItems: 'center', gap: 6},
  label: {fontSize: 11, fontWeight: '700', color: colors.muted},
  time: {fontSize: 18, fontWeight: '900', color: colors.ink},
  timeHint: {fontSize: 10, fontWeight: '600', color: colors.muted},
  attendanceStatus: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 11,
  },
  statusComplete: {backgroundColor: colors.successSoft},
  statusPunchedIn: {backgroundColor: colors.primarySoft},
  statusNotStarted: {backgroundColor: colors.canvas},
  attendanceStatusText: {fontSize: 10, fontWeight: '800'},
  statusTextComplete: {color: colors.success},
  statusTextPunchedIn: {color: colors.primaryDark},
  statusTextNotStarted: {color: colors.muted},
  locationVerification: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  locationCopy: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10},
  locationIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  locationTextGroup: {flex: 1, gap: 3},
  locationTitle: {fontSize: 11, fontWeight: '800', color: colors.ink},
  locationDescription: {fontSize: 10, lineHeight: 14, color: colors.muted},
  verifyButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  verifyButtonText: {fontSize: 10, fontWeight: '800', color: colors.primaryDark},
  disabledButton: {opacity: 0.5},
  previewContainer: {position: 'relative'},
  preview: {width: '100%', height: 230, borderRadius: 16},
  removePhotoButton: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 40,
    height: 40,
    borderRadius: 13,
  },
  selfiePlaceholder: {
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    padding: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    borderRadius: 16,
    backgroundColor: colors.canvas,
  },
  cameraIcon: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
  },
  placeholderTitle: {fontSize: 15, fontWeight: '800', color: colors.ink},
});

export default WorkerAttendanceScreen;
