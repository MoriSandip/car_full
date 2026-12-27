
import React, { useEffect, useState } from 'react';
import {
  PermissionsAndroid,
  Platform,
  StyleSheet,
} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import Feather from 'react-native-vector-icons/Feather';
import {
  launchCamera,
  launchImageLibrary,
  type Asset,
} from 'react-native-image-picker';
import {
  describeImageAsset,
  MAX_IMAGE_UPLOAD_BASE64_LENGTH,
  MAX_IMAGE_UPLOAD_SIZE_BYTES,
  normalizeImageAsset,
  photoPickerOptions,
} from '../../utils/mobile-image';
import { useDispatch } from 'react-redux';
import {
  ActionButton,
  Card,
  colors,
  InfoMessage,
  Page,
  showGlobalAlert,
  TextField,
} from '../../components/mobile/ui';
import RemoteImage from '../../components/mobile/RemoteImage';
import {
  useCustomerLoginMutation,
  useCustomerRegisterMutation,
  useRequestLoginOtpMutation,
  useRequestPasswordResetMutation,
  useResendLoginOtpMutation,
  useResendPasswordOtpMutation,
  useResetPasswordMutation,
  useVerifyPasswordOtpMutation,
  useVerifyLoginOtpMutation,
  useWorkerLoginMutation,
  userFromLogin,
} from '../../store/auth.api';
import { AppRole, setCredentials } from '../../store/auth.slice';
import { useMobileSettings } from '../../settings/mobile-settings';
import {useLoadingPress} from '../../components/mobile/use-loading-press';
import MotionAwareActivityIndicator from '../../components/mobile/motion-aware-activity-indicator';

const readError = (error: unknown) => {
  const response = error as {
    data?: { message?: string; error?: { message?: string } };
    message?: string;
  };
  return (
    response.data?.message ||
    response.data?.error?.message ||
    response.message ||
    'Could not connect. Check your network and try again.'
  );
};

const AuthScreen = ({
  initialRegistering = false,
}: {
  initialRegistering?: boolean;
}) => {
  const { palette } = useMobileSettings();
  const dispatch = useDispatch();
  const [role, setRole] = useState<AppRole>('CUSTOMER');
  const [registering, setRegistering] = useState(initialRegistering);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [profileImage, setProfileImage] = useState<Asset | null>(null);
  const [profileImagePreview, setProfileImagePreview] = useState('');
  const [email, setEmail] = useState('');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>(
    'password',
  );
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [loginResendSeconds, setLoginResendSeconds] = useState(0);
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [passwordResetComplete, setPasswordResetComplete] = useState(false);
  const [resetResendSeconds, setResetResendSeconds] = useState(0);
  const [recovering, setRecovering] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [otpIdentifierError, setOtpIdentifierError] = useState('');
  const [otpCodeError, setOtpCodeError] = useState('');
  const [resetCodeError, setResetCodeError] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');

  const [customerLogin, customerState] = useCustomerLoginMutation();
  const [workerLogin, workerState] = useWorkerLoginMutation();
  const [requestLoginOtp, requestOtpState] = useRequestLoginOtpMutation();
  const [resendLoginOtp, resendLoginOtpState] = useResendLoginOtpMutation();
  const [verifyLoginOtp, verifyOtpState] = useVerifyLoginOtpMutation();
  const [registerCustomer, registerState] = useCustomerRegisterMutation();
  const [requestPasswordReset, requestResetState] =
    useRequestPasswordResetMutation();
  const [resendPasswordOtp, resendPasswordOtpState] =
    useResendPasswordOtpMutation();
  const [verifyPasswordOtp, verifyPasswordOtpState] =
    useVerifyPasswordOtpMutation();
  const [resetPassword, resetPasswordState] = useResetPasswordMutation();
  const isLoading =
    customerState.isLoading ||
    workerState.isLoading ||
    registerState.isLoading ||
    requestResetState.isLoading ||
    resetPasswordState.isLoading;
  const isOtpLoading =
    requestOtpState.isLoading ||
    resendLoginOtpState.isLoading ||
    verifyOtpState.isLoading ||
    resendPasswordOtpState.isLoading ||
    verifyPasswordOtpState.isLoading;

  useEffect(() => {
    if (loginResendSeconds <= 0) return;
    const timer = setTimeout(
      () => setLoginResendSeconds(seconds => seconds - 1),
      1000,
    );
    return () => clearTimeout(timer);
  }, [loginResendSeconds]);

  useEffect(() => {
    if (resetResendSeconds <= 0) return;
    const timer = setTimeout(
      () => setResetResendSeconds(seconds => seconds - 1),
      1000,
    );
    return () => clearTimeout(timer);
  }, [resetResendSeconds]);

  const selectProfileImage = async (source: 'camera' | 'library') => {
    setError('');
    try {
      if (source === 'camera' && Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          setError('Camera permission is required to take a profile photo.');
          return;
        }
      }

      const options = photoPickerOptions(0.7, 1024);
      const result =
        source === 'camera'
          ? await launchCamera({
              ...options,
              cameraType: 'front',
              saveToPhotos: false,
            })
          : await launchImageLibrary(options);
      if (result.didCancel) return;
      if (result.errorCode || result.errorMessage) {
        setError(
          `Photo picker error (${result.errorCode || 'unknown'}): ${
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
      setProfileImage(null);
      setProfileImagePreview(asset.uri || '');
      const normalizedAsset = normalizeImageAsset(asset);
      if (!asset.uri) {
        setError(
          `Image data is available, but the picker did not return a preview URI. ${describeImageAsset(
            asset,
          )}`,
        );
        return;
      }
      if (
        (normalizedAsset.fileSize !== undefined &&
          normalizedAsset.fileSize > MAX_IMAGE_UPLOAD_SIZE_BYTES) ||
        normalizedAsset.base64.length > MAX_IMAGE_UPLOAD_BASE64_LENGTH
      ) {
        setError('Profile photo must be 5 MB or smaller.');
        return;
      }
      setProfileImage(normalizedAsset);
    } catch (pickerError) {
      setError(
        pickerError instanceof Error
          ? pickerError.message
          : 'Could not open the photo picker.',
      );
    }
  };

  const showProfileImageOptions = () => {
    showGlobalAlert(
      'Profile photo',
      'Take a photo or choose one from your gallery.',
      [
        {
          text: 'Take photo',
          onPress: () => {
            selectProfileImage('camera');
          },
        },
        {
          text: 'Choose from gallery',
          onPress: () => {
            selectProfileImage('library');
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const changeRole = (nextRole: AppRole) => {
    setRole(nextRole);
    setRegistering(false);
    setCodeSent(false);
    setOtpRequested(false);
    setOtpCode('');
    setLoginResendSeconds(0);
    setResetCode('');
    setResetToken('');
    setResetResendSeconds(0);
    setConfirmPassword('');
    setConfirmPasswordError('');
    setError('');
    setNotice('');
    setEmailError('');
    setPasswordError('');
    setNameError('');
    setPhoneError('');
    setOtpIdentifierError('');
    setOtpCodeError('');
    setResetCodeError('');
    setNewPasswordError('');
  };

  const handleRequestLoginOtp = async () => {
    setError('');
    setNotice('');
    const normalizedEmail = otpIdentifier.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setOtpIdentifierError('Enter a valid email address.');
      setError('Enter a valid email address.');
      return;
    }
    setOtpIdentifierError('');

    try {
      const response = await requestLoginOtp({
        role,
        email: normalizedEmail,
      }).unwrap();
      setOtpRequested(true);
      setLoginResendSeconds(60);
      setOtpCode('');
      setNotice(response.message);
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  const handleResendLoginOtp = async () => {
    setError('');
    try {
      const response = await resendLoginOtp({
        role,
        email: otpIdentifier.trim().toLowerCase(),
      }).unwrap();
      setLoginResendSeconds(60);
      setOtpCode('');
      setNotice(response.message);
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  const handleVerifyLoginOtp = async () => {
    setError('');
    setNotice('');
    if (otpCode.length !== 6) {
      setOtpCodeError('Enter the 6-digit OTP.');
      setError('Enter the 6-digit OTP.');
      return;
    }
    setOtpCodeError('');
    try {
      const response = await verifyLoginOtp({
        role,
        email: otpIdentifier.trim().toLowerCase(),
        otp: otpCode,
      }).unwrap();
      dispatch(setCredentials(userFromLogin(response, role)));
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  const handleRequestReset = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setEmailError('Enter your account email address.');
      setError('Enter your account email address.');
      return;
    }
    setEmailError('');

    try {
      const response = await requestPasswordReset({
        email: email.trim().toLowerCase(),
        role,
      }).unwrap();
      setCodeSent(true);
      setResetResendSeconds(60);
      setNotice(response.message);
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  const handleResendPasswordOtp = async () => {
    setError('');
    try {
      const response = await resendPasswordOtp({
        email: email.trim().toLowerCase(),
        role,
      }).unwrap();
      setResetResendSeconds(60);
      setResetCode('');
      setNotice(response.message);
    } catch (requestError) {
      setError(readError(requestError));
    }
  };
  const resendLoginAction = useLoadingPress(
    handleResendLoginOtp,
    resendLoginOtpState.isLoading,
    isOtpLoading || loginResendSeconds > 0,
  );
  const resendPasswordAction = useLoadingPress(
    handleResendPasswordOtp,
    resendPasswordOtpState.isLoading,
    isLoading || resetResendSeconds > 0,
  );

  const handleVerifyPasswordOtp = async () => {
    setError('');
    if (resetCode.length !== 6) {
      setResetCodeError('Enter the 6-digit code from your email.');
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setResetCodeError('');
    try {
      const result = await verifyPasswordOtp({
        email: email.trim().toLowerCase(),
        role,
        otp: resetCode,
      }).unwrap();
      setResetToken(result.data.resetToken);
      setNotice(result.message);
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  const handleResetPassword = async () => {
    setError('');
    setNotice('');
    if (
      newPassword.length < 8 ||
      newPassword.length > 72 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      setNewPasswordError(
        'Use 8-72 characters with uppercase, lowercase, and a number.',
      );
      setError('Choose a stronger password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setConfirmPasswordError('Passwords do not match.');
      setError('Passwords do not match.');
      return;
    }
    setNewPasswordError('');
    setConfirmPasswordError('');

    try {
      await resetPassword({
        resetToken,
        newPassword,
        confirmPassword,
      }).unwrap();
      setRecovering(false);
      setCodeSent(false);
      setResetToken('');
      setResetCode('');
      setNewPassword('');
      setConfirmPassword('');
      setPassword('');
      setPasswordResetComplete(true);
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  const handleSubmit = async () => {
    setError('');
    setNotice('');
    const missingEmail = !email.trim();
    const missingPassword = !password;
    setEmailError(missingEmail ? 'Enter your email address.' : '');
    setPasswordError(missingPassword ? 'Enter your password.' : '');
    if (missingEmail || missingPassword) {
      setError('Enter your email and password.');
      return;
    }
    const missingName = registering && !name.trim();
    const invalidPhone = registering && phone.trim().length < 10;
    setNameError(missingName ? 'Enter your full name.' : '');
    setPhoneError(invalidPhone ? 'Enter a valid phone number.' : '');
    if (missingName || invalidPhone) {
      setError('Enter your name and a valid phone number.');
      return;
    }

    try {
      if (role === 'CUSTOMER' && registering) {
        await registerCustomer({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          address: address.trim(),
          password,
          ...(profileImage?.base64 && profileImage.type
            ? {
                profileImage: {
                  image: profileImage.base64,
                  mimeType: profileImage.type as
                    | 'image/jpeg'
                    | 'image/png'
                    | 'image/webp',
                },
              }
            : {}),
        }).unwrap();
        setRegistering(false);
      }

      const response =
        role === 'CUSTOMER'
          ? await customerLogin({
              email: email.trim().toLowerCase(),
              password,
            }).unwrap()
          : await workerLogin({
              email: email.trim().toLowerCase(),
              password,
            }).unwrap();

      dispatch(setCredentials(userFromLogin(response, role)));
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  if (passwordResetComplete) {
    return (
      <Page contentStyle={[styles.page, {backgroundColor: palette.canvas}]}>
        <View style={styles.successScreen}>
          <View style={styles.successIcon}>
            <Text style={styles.successIconText}>✓</Text>
          </View>
          <Text style={styles.successEyebrow}>ACCOUNT SECURITY</Text>
          <Text style={styles.successTitle}>Password updated</Text>
          <Text style={styles.successCopy}>
            Your password has been changed successfully. Sign in with your new
            password to continue.
          </Text>
          <ActionButton
            title="Return to sign in"
            onPress={() => setPasswordResetComplete(false)}
          />
        </View>
      </Page>
    );
  }

  return (
    <Page contentStyle={[styles.page, {backgroundColor: palette.canvas}]}>
      <View style={styles.screen}>
      

        <View style={styles.content}>
          <View style={styles.sectionHeading}>
            <View>
              <Text style={styles.sectionEyebrow}>PORTAL ACCESS</Text>
              <Text style={styles.sectionTitle}>
                {recovering
                  ? 'Account recovery'
                  : registering
                    ? 'Join CarWash'
                    : 'Sign in to continue'}
              </Text>
            </View>
            <View style={styles.sectionBadge}>
              <Text style={styles.sectionBadgeText}>SECURE LOGIN</Text>
            </View>
          </View>

          <Text style={styles.fieldLabel}>I AM SIGNING IN AS</Text>
          <View style={styles.roleSwitch}>
            {(['CUSTOMER', 'WORKER'] as const).map(option => {
              const selected = role === option;
              return (
                <TouchableOpacity
                  key={option}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => changeRole(option)}
                  style={[
                    styles.roleCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                    },
                    selected && {
                      borderColor: palette.primary,
                      backgroundColor: palette.primarySoft,
                    },
                  ]}
                >
                  <View style={styles.roleTop}>
                    <View
                      style={[
                        styles.roleIconBox,
                        {
                          backgroundColor: selected
                            ? palette.primarySoft
                            : palette.surfaceMuted,
                        },
                      ]}
                    >
                      <Feather
                        name={option === 'CUSTOMER' ? 'user' : 'briefcase'}
                        size={18}
                        color={selected ? palette.primary : palette.muted}
                      />
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        selected && styles.radioOuterActive,
                      ]}
                    >
                      {selected ? <View style={styles.radioInner} /> : null}
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.roleTitle,
                      {color: selected ? palette.primaryDark : palette.ink},
                    ]}
                  >
                    {option === 'CUSTOMER' ? 'Customer' : 'Worker'}
                  </Text>
                  <Text style={styles.roleDescription}>
                    {option === 'CUSTOMER'
                      ? 'Book services & manage vehicles'
                      : 'Accept jobs & manage services'}
                  </Text>
                  <View
                    style={[
                      styles.roleBottomLine,
                      selected && styles.roleBottomLineActive,
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {!recovering && !registering && (
            <>
              <Text style={styles.fieldLabel}>CHOOSE SIGN-IN METHOD</Text>
              <View style={styles.loginMethodSwitch}>
                {(['password', 'otp'] as const).map(method => (
                  <TouchableOpacity
                    key={method}
                    accessibilityRole="button"
                    accessibilityState={{ selected: loginMethod === method }}
                    onPress={() => {
                      setLoginMethod(method);
                      setOtpRequested(false);
                      setOtpCode('');
                      setLoginResendSeconds(0);
                      setError('');
                      setNotice('');
                    }}
                    style={[
                      styles.otpChannelOption,
                      loginMethod === method && styles.otpChannelSelected,
                    ]}
                  >
                    <Feather
                      name={method === 'password' ? 'lock' : 'mail'}
                      size={15}
                      color={
                        loginMethod === method
                          ? palette.primary
                          : palette.muted
                      }
                    />
                    <Text
                      style={[
                        styles.roleText,
                        loginMethod === method && styles.roleTextSelected,
                      ]}
                    >
                      {method === 'password' ? 'Email & password' : 'Login with OTP'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <Card style={styles.authCard}>
            <View style={styles.cardHeading}>
              <View>
                <Text style={styles.cardEyebrow}>
                  {recovering
                    ? 'SECURITY & ACCESS'
                    : registering
                      ? 'PERSONAL INFORMATION'
                      : loginMethod === 'otp'
                        ? 'ONE-TIME PASSWORD'
                        : 'ACCOUNT CREDENTIALS'}
                </Text>
                <Text style={styles.cardTitle}>
                  {recovering
                    ? 'Reset your password'
                    : registering
                      ? 'Your details'
                      : loginMethod === 'otp'
                        ? 'Verify your email'
                        : 'Welcome back'}
                </Text>
              </View>
              <View style={styles.cardHeaderMark}>
                <Feather
                  name="sparkles"
                  size={17}
                  color={palette.primary}
                />
              </View>
            </View>

            {!recovering && registering && (
              <TextField
                accessibilityLabel="Full name"
                placeholder="Full name"
                value={name}
                onChangeText={value => {
                  setName(value);
                  setNameError('');
                }}
                invalid={Boolean(nameError)}
                error={nameError}
                autoCapitalize="words"
                returnKeyType="next"
              />
            )}
            {!recovering && registering && (
              <View style={styles.profilePhotoSection}>
                {profileImage?.uri ? (
                  <RemoteImage
                    source={{ uri: profileImagePreview || profileImage.uri }}
                    style={styles.profilePhoto}
                    onError={event =>
                      setError(
                        `Profile photo was selected, but its preview could not load: ${
                          event.nativeEvent.error || 'Image source is unavailable.'
                        }`,
                      )
                    }
                  />
                ) : profileImagePreview ? (
                  <RemoteImage
                    source={{ uri: profileImagePreview }}
                    style={styles.profilePhoto}
                    onError={event =>
                      setError(
                        `Profile photo was selected, but its preview could not load: ${
                          event.nativeEvent.error || 'Image source is unavailable.'
                        }`,
                      )
                    }
                  />
                ) : (
                  <View style={styles.profilePhotoPlaceholder}>
                    <Text style={styles.profilePhotoInitial}>
                      {name.trim().charAt(0).toUpperCase() || 'U'}
                    </Text>
                  </View>
                )}
                <View style={styles.profilePhotoCopy}>
                  <Text style={styles.profilePhotoTitle}>Profile photo</Text>
                  <Text style={styles.profilePhotoHint}>
                    Optional · JPEG, PNG or WebP
                  </Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={showProfileImageOptions}
                  >
                    <Text style={styles.footerLink}>
                      {profileImagePreview ? 'Change photo' : 'Take or choose photo'}
                    </Text>
                  </TouchableOpacity>
                  {profileImagePreview ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => {
                        setProfileImage(null);
                        setProfileImagePreview('');
                        setError('');
                      }}
                    >
                      <Text style={styles.profilePhotoRemove}>Remove photo</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            )}
            {!recovering && !registering && loginMethod === 'otp' ? null : (
              <TextField
                accessibilityLabel="Email address"
                placeholder="Email address"
                value={email}
                onChangeText={value => {
                  setEmail(value);
                  setEmailError('');
                }}
                invalid={Boolean(emailError)}
                error={emailError}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                editable={!recovering || !codeSent}
                returnKeyType="next"
              />
            )}
            {!recovering && !registering && loginMethod === 'otp' && (
              <>
                <TextField
                  accessibilityLabel="Registered email address"
                  placeholder="Registered email address"
                  value={otpIdentifier}
                  onChangeText={value => {
                    setOtpIdentifier(value);
                    setOtpIdentifierError('');
                    setOtpRequested(false);
                    setOtpCode('');
                    setLoginResendSeconds(0);
                  }}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  invalid={Boolean(otpIdentifierError)}
                  error={otpIdentifierError}
                  textContentType="emailAddress"
                  returnKeyType="next"
                />
                {otpRequested && (
                  <>
                    <Text style={styles.otpHint}>
                      If the email matches an active account, a code has been sent. It expires in 5 minutes.
                    </Text>
                    <TextField
                      accessibilityLabel="6-digit login OTP"
                      placeholder="6-digit OTP"
                      value={otpCode}
                      onChangeText={value => {
                        setOtpCode(value.replace(/\D/g, '').slice(0, 6));
                        setOtpCodeError('');
                      }}
                      invalid={Boolean(otpCodeError)}
                      error={otpCodeError}
                      keyboardType="number-pad"
                      autoComplete="one-time-code"
                      maxLength={6}
                      returnKeyType="done"
                      onSubmitEditing={handleVerifyLoginOtp}
                    />
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityState={{
                        disabled: resendLoginAction.isDisabled,
                        busy: resendLoginAction.isLoading,
                      }}
                      disabled={resendLoginAction.isDisabled}
                      onPress={resendLoginAction.onPress}
                    >
                      {resendLoginAction.isLoading ? (
                        <MotionAwareActivityIndicator color={palette.primary} />
                      ) : (
                        <Text style={styles.footerLink}>
                          {loginResendSeconds > 0
                            ? `Resend code in ${loginResendSeconds}s`
                            : 'Resend code'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
            {!recovering && registering && (
              <TextField
                accessibilityLabel="Phone number"
                placeholder="Phone number"
                value={phone}
                onChangeText={value => {
                  setPhone(value);
                  setPhoneError('');
                }}
                invalid={Boolean(phoneError)}
                error={phoneError}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                returnKeyType="next"
              />
            )}
            {!recovering && registering && (
              <TextField
                accessibilityLabel="Address"
                placeholder="Address (optional)"
                value={address}
                onChangeText={setAddress}
                autoCapitalize="words"
                returnKeyType="next"
              />
            )}
            {recovering && codeSent && !resetToken ? (
              <TextField
                accessibilityLabel="6-digit reset code"
                placeholder="6-digit reset code"
                value={resetCode}
                onChangeText={value => {
                  setResetCode(value.replace(/\D/g, '').slice(0, 6));
                  setResetCodeError('');
                }}
                invalid={Boolean(resetCodeError)}
                error={resetCodeError}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                maxLength={6}
                returnKeyType="done"
                onSubmitEditing={handleVerifyPasswordOtp}
              />
            ) : recovering && resetToken ? (
              <>
                <TextField
                  accessibilityLabel="New password"
                  placeholder="New password (upper/lowercase and number)"
                  value={newPassword}
                  onChangeText={value => {
                    setNewPassword(value);
                    setNewPasswordError('');
                  }}
                  invalid={Boolean(newPasswordError)}
                  error={newPasswordError}
                  secureTextEntry
                  autoCapitalize="none"
                  textContentType="newPassword"
                  maxLength={72}
                  returnKeyType="done"
                  onSubmitEditing={handleResetPassword}
                />
                <TextField
                  accessibilityLabel="Confirm new password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChangeText={value => {
                    setConfirmPassword(value);
                    setConfirmPasswordError('');
                  }}
                  invalid={Boolean(confirmPasswordError)}
                  error={confirmPasswordError}
                  secureTextEntry
                  autoCapitalize="none"
                  textContentType="newPassword"
                  maxLength={72}
                  returnKeyType="done"
                  onSubmitEditing={handleResetPassword}
                />
              </>
            ) : !recovering && (registering || loginMethod === 'password') ? (
              <TextField
                accessibilityLabel="Password"
                placeholder={
                  registering ? 'Create password (8+ characters)' : 'Password'
                }
                value={password}
                onChangeText={value => {
                  setPassword(value);
                  setPasswordError('');
                }}
                invalid={Boolean(passwordError)}
                error={passwordError}
                secureTextEntry
                autoCapitalize="none"
                textContentType={registering ? 'newPassword' : 'password'}
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
              />
            ) : null}
            {notice ? <InfoMessage text={notice} variant="success" /> : null}
            {error ? <InfoMessage text={error} variant="error" /> : null}
            <ActionButton
              title={
                isLoading || isOtpLoading
                  ? 'Please wait...'
                  : recovering
                    ? resetToken
                      ? 'Reset password'
                      : codeSent
                      ? 'Verify reset code'
                    : 'Send reset code'
                  : registering
                  ? 'Create account'
                  : loginMethod === 'otp'
                  ? otpRequested
                    ? 'Verify OTP and sign in'
                    : 'Send OTP'
                  : `Sign in as ${role === 'CUSTOMER' ? 'customer' : 'worker'}`
              }
              onPress={
                recovering
                  ? resetToken
                    ? handleResetPassword
                    : codeSent
                    ? handleVerifyPasswordOtp
                    : handleRequestReset
                  : loginMethod === 'otp' && !registering
                  ? otpRequested
                    ? handleVerifyLoginOtp
                    : handleRequestLoginOtp
                  : handleSubmit
              }
              disabled={isLoading || isOtpLoading}
            />
            <View style={styles.trustNote}>
              <Text style={styles.trustIcon}>✓</Text>
              <Text style={styles.trustText}>
                Your account information is protected with secure authentication.
              </Text>
            </View>
          </Card>

          {recovering ? (
            <View style={styles.footer}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setRecovering(false);
                  setCodeSent(false);
                  setResetToken('');
                  setResetCode('');
                  setResetResendSeconds(0);
                  setConfirmPassword('');
                  setError('');
                  setNotice('');
                }}
              >
                <Text style={styles.footerLink}>Return to sign in</Text>
              </TouchableOpacity>
              {codeSent && !resetToken ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: resendPasswordAction.isDisabled,
                    busy: resendPasswordAction.isLoading,
                  }}
                  disabled={resendPasswordAction.isDisabled}
                  onPress={resendPasswordAction.onPress}
                >
                  {resendPasswordAction.isLoading ? (
                    <MotionAwareActivityIndicator color={palette.primary} />
                  ) : (
                    <Text style={styles.footerLink}>
                      {resetResendSeconds > 0
                        ? `Resend code in ${resetResendSeconds}s`
                        : 'Resend code'}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
          ) : role === 'CUSTOMER' ? (
            <View style={styles.footer}>
              <Text style={styles.footerPrompt}>
                {registering ? 'Already have an account?' : 'New to CarWash?'}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setRegistering(!registering);
                  setError('');
                  setNotice('');
                }}
              >
                <Text style={styles.footerLink}>
                  {registering ? 'Sign in' : 'Create account'}
                </Text>
              </TouchableOpacity>
              {!registering && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => {
                    setRecovering(true);
                    setCodeSent(false);
                    setResetToken('');
                    setResetCode('');
                    setError('');
                    setNotice('');
                  }}
                >
                  <Text style={styles.footerLink}>Forgot password?</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.footerColumn}>
              <InfoMessage text="Worker accounts are created by your administrator." />
              {!registering && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => {
                    setRecovering(true);
                    setCodeSent(false);
                    setResetToken('');
                    setResetCode('');
                    setError('');
                    setNotice('');
                  }}
                >
                  <Text style={styles.footerLink}>Forgot password?</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          <View style={styles.bottomMeta}>
            <Text style={styles.bottomMetaText}>CARWASH SERVICE PLATFORM</Text>
            <Text style={styles.bottomMetaDot}>•</Text>
            <Text style={styles.bottomMetaText}>ALL RIGHTS RESERVED</Text>
          </View>
        </View>
      </View>
    </Page>
  );
};

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 20,
    backgroundColor: '#F3F6FA',
  },
  screen: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    maxWidth: 620,
    paddingBottom: 18,
  },
  hero: {
    minHeight: 108,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
    overflow: 'hidden',
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    justifyContent: 'space-between',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 1,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMarkWrap: {
    width: 42,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMark: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  brandName: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  brandCaption: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.25,
    marginTop: 2,
  },
  securePill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  securePillText: {
    color: '#D8F4F2',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  heroCopy: { marginTop: 26, zIndex: 1 },
  heroEyebrow: {
    color: '#9ED9DF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.7,
    maxWidth: 330,
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.76)',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
    maxWidth: 300,
  },
  heroBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
    zIndex: 1,
  },
  heroAccentLine: {
    width: 24,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#8BD3D8',
  },
  heroTag: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  heroOrbOne: {
    position: 'absolute',
    right: -80,
    top: 28,
    width: 220,
    height: 220,
    borderRadius: 8,
    borderWidth: 30,
    borderColor: 'rgba(255,255,255,0.055)',
  },
  heroOrbTwo: {
    position: 'absolute',
    right: 76,
    bottom: -80,
    width: 130,
    height: 130,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.045)',
  },
  content: { paddingHorizontal: 20, paddingTop: 24 },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  sectionEyebrow: {
    color: '#8492A4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  sectionTitle: {
    color: '#172B43',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  sectionBadge: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#E8F1F5',
  },
  sectionBadgeText: {
    color: '#39728A',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  fieldLabel: {
    color: '#78889A',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 10,
  },
  roleSwitch: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  roleCard: {
    flex: 1,
    minHeight: 112,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1E7EF',
  },
  roleCardActive: {
    borderColor: '#2C7894',
    backgroundColor: '#F1F8FA',
  },
  roleTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  roleIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F0F3F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconBoxActive: { backgroundColor: '#DDEEF2' },
  roleIcon: { fontSize: 20, color: '#8A98A9', fontWeight: '700' },
  roleIconActive: { color: '#216B85' },
  radioOuter: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#C6D0DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: '#28758F' },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#28758F',
  },
  roleTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#536276',
    marginBottom: 4,
  },
  roleTitleActive: { color: '#1D607B' },
  roleDescription: {
    fontSize: 10,
    lineHeight: 14,
    color: '#8A97A7',
    fontWeight: '500',
  },
  roleBottomLine: {
    width: 24,
    height: 4,
    borderRadius: 6,
    backgroundColor: 'transparent',
    marginTop: 10,
  },
  roleBottomLineActive: { backgroundColor: '#28758F' },
  loginMethodSwitch: {
    flexDirection: 'row',
    marginBottom: 16,
    padding: 4,
    borderRadius: 8,
    backgroundColor: '#E8EDF3',
    gap: 4,
  },
  otpChannelOption: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 8,
  },
  otpChannelSelected: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#20364D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  methodIcon: { color: '#8997A7', fontSize: 14, fontWeight: '800' },
  methodIconSelected: { color: '#246D87' },
  roleText: { color: '#778699', fontSize: 12, fontWeight: '700' },
  roleTextSelected: { color: '#1F5F79' },
  authCard: {
    padding: 12,
    gap: 12,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EDF3',
    
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardEyebrow: {
    color: '#8493A4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.35,
    marginBottom: 6,
  },
  cardTitle: {
    color: '#1B2F46',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardHeaderMark: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#EAF3F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderMarkText: {
    color: '#28768C',
    fontSize: 18,
    fontWeight: '800',
  },
  profilePhotoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.canvas,
  },
  profilePhoto: { width: 58, height: 58, borderRadius: 8 },
  profilePhotoPlaceholder: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.paleBlue,
  },
  profilePhotoInitial: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
  },
  profilePhotoCopy: { flex: 1, gap: 4 },
  profilePhotoTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.ink,
  },
  profilePhotoHint: { fontSize: 10, color: colors.muted },
  profilePhotoRemove: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.danger,
  },
  otpHint: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
    paddingHorizontal: 2,
  },
  trustNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 4,
  },
  trustIcon: { color: '#28836F', fontSize: 12, fontWeight: '900' },
  trustText: { flex: 1, color: '#8794A3', fontSize: 10, lineHeight: 14 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },
  footerColumn: { alignItems: 'center', gap: 10, marginTop: 16 },
  footerPrompt: { color: colors.muted, fontSize: 12 },
  footerLink: {
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '800',
  },
  bottomMeta: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 22,
    marginBottom: 8,
  },
  bottomMetaText: {
    color: '#A0AAB6',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  bottomMetaDot: { color: '#B4BEC8', fontSize: 10 },
  successScreen: {
    flex: 1,
    minHeight: 420,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 26,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    margin: 18,
    gap: 12,
  },
  successIcon: {
    width: 66,
    height: 66,
    borderRadius: 8,
    backgroundColor: '#E5F4EF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  successIconText: { color: '#238269', fontSize: 34, fontWeight: '800' },
  successEyebrow: {
    color: '#8493A4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  successTitle: { color: '#1B2F46', fontSize: 24, fontWeight: '800' },
  successCopy: {
    color: '#778698',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 12,
  },
});

export default AuthScreen;
