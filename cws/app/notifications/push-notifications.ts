import AsyncStorage from '@react-native-async-storage/async-storage';
import messaging, {
  FirebaseMessagingTypes,
} from '@react-native-firebase/messaging';
import {PermissionsAndroid, Platform} from 'react-native';
import {API_BASE_URL} from '../config/api';
import {store} from '../store/store';
import {notificationApi} from '../store/notification.api';

const DEVICE_ID_STORAGE_KEY = 'deverp.push-device-id';
const messageListeners = new Set<
  (message: FirebaseMessagingTypes.RemoteMessage) => void
>();
let queuedForegroundMessage: FirebaseMessagingTypes.RemoteMessage | null = null;
const tapListeners = new Set<
  (message: FirebaseMessagingTypes.RemoteMessage) => void
>();
let queuedTap: FirebaseMessagingTypes.RemoteMessage | null = null;
let started = false;
let registeredIdentity = '';
let registeredDeviceToken = '';
let registrationQueue = Promise.resolve();

const publish = (
  listeners: Set<(message: FirebaseMessagingTypes.RemoteMessage) => void>,
  message: FirebaseMessagingTypes.RemoteMessage,
) => listeners.forEach(listener => listener(message));

export const subscribeToForegroundPush = (
  listener: (message: FirebaseMessagingTypes.RemoteMessage) => void,
) => {
  messageListeners.add(listener);
  if (queuedForegroundMessage) {
    const message = queuedForegroundMessage;
    queuedForegroundMessage = null;
    listener(message);
  }
  return () => {
    messageListeners.delete(listener);
  };
};

export const subscribeToPushTaps = (
  listener: (message: FirebaseMessagingTypes.RemoteMessage) => void,
) => {
  tapListeners.add(listener);
  if (queuedTap) {
    listener(queuedTap);
    queuedTap = null;
  }
  return () => {
    tapListeners.delete(listener);
  };
};

const publishTap = (message: FirebaseMessagingTypes.RemoteMessage) => {
  if (!tapListeners.size) {
    queuedTap = message;
    return;
  }
  publish(tapListeners, message);
};

const getDeviceId = async () => {
  const saved = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (saved) return saved;
  const id = `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
  return id;
};

const notificationRole = (role: string) => {
  switch (role.toUpperCase()) {
    case 'CUSTOMER':
    case 'WORKER':
    case 'ADMIN':
    case 'SUPER_ADMIN':
      return role.toUpperCase();
    default:
      return null;
  }
};

const unregisterDevice = async (
  token: string,
  deviceToken: string,
) => {
  if (!API_BASE_URL) return;
  const response = await fetch(`${API_BASE_URL}/notifications/devices`, {
    method: 'DELETE',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'x-client-platform': 'mobile',
    },
    body: JSON.stringify({token: deviceToken}),
  });
  if (!response.ok) {
    throw new Error(`Could not unregister notification device (${response.status}).`);
  }
};

const registerCurrentDevice = async () => {
  const {token, user, hydrated} = store.getState().auth;
  if (!hydrated) return;

  const nextIdentity =
    token && user
      ? `${token}:${user._id}:${notificationRole(user.role) || ''}`
      : '';
  if (nextIdentity === registeredIdentity) return;

  const previous = registeredIdentity;
  if (previous) {
    const [previousToken] = previous.split(':');
    if (registeredDeviceToken) {
      await unregisterDevice(previousToken, registeredDeviceToken);
    }
    registeredIdentity = '';
    registeredDeviceToken = '';
  }

  if (!token || !user || !notificationRole(user.role)) {
    registeredIdentity = '';
    return;
  }

  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) return;
  } else if (Platform.OS === 'ios') {
    const permission = await messaging().requestPermission();
    if (
      permission !== messaging.AuthorizationStatus.AUTHORIZED &&
      permission !== messaging.AuthorizationStatus.PROVISIONAL
    ) {
      return;
    }
    await messaging().registerDeviceForRemoteMessages();
  }

  const deviceToken = await messaging().getToken();
  const deviceId = await getDeviceId();
  await store
    .dispatch(
      notificationApi.endpoints.registerPushDevice.initiate({
        token: deviceToken,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        deviceId,
      }),
    )
    .unwrap();
  registeredIdentity = nextIdentity;
  registeredDeviceToken = deviceToken;
};

export const startPushNotifications = () => {
  if (started) return;
  started = true;

  store.subscribe(() => {
    registrationQueue = registrationQueue
      .then(registerCurrentDevice)
      .catch(error => {
        console.warn('Push notification registration failed.', error);
      });
  });

  try {
    const client = messaging();
    client.onTokenRefresh(() => {
      registrationQueue = registrationQueue
        .then(async () => {
          if (registeredIdentity && registeredDeviceToken) {
            const [previousToken] = registeredIdentity.split(':');
            await unregisterDevice(previousToken, registeredDeviceToken);
          }
          registeredIdentity = '';
          registeredDeviceToken = '';
          await registerCurrentDevice();
        })
        .catch(error => {
          console.warn('Push notification token refresh failed.', error);
        });
    });

    client.onMessage(message => {
      store.dispatch(notificationApi.util.invalidateTags(['Notifications']));
      if (messageListeners.size) {
        publish(messageListeners, message);
      } else {
        queuedForegroundMessage = message;
      }
    });

    client.onNotificationOpenedApp(publishTap);
    client
      .getInitialNotification()
      .then(message => {
        if (message) publishTap(message);
      })
      .catch(error => {
        console.warn('Could not read the initial push notification.', error);
      });

    registrationQueue = registrationQueue
      .then(registerCurrentDevice)
      .catch(error => {
        console.warn('Push notification setup failed.', error);
      });
  } catch (error) {
    started = false;
    console.warn('Firebase Messaging is not available on this installation.', error);
  }
};

export const handleBackgroundPush = async (
  _message: FirebaseMessagingTypes.RemoteMessage,
) => {
  // Notification payloads are displayed by the operating system in background.
};
