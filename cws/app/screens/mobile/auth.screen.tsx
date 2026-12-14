import React, { useState } from 'react';
import {
  Alert,
<<<<<<< HEAD
  Image,
=======
>>>>>>> 85c1ddb (new_Changes)
  PermissionsAndroid,
  Platform,

  StyleSheet,


} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedPressable as Pressable } from '../../components/mobile/themed';
import LinearGradient from 'react-native-linear-gradient';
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
  TextField,
} from '../../components/mobile/ui';
import RemoteImage from '../../components/mobile/RemoteImage';
import {
  useCustomerLoginMutation,
  useCustomerRegisterMutation,
  useRequestLoginOtpMutation,
  useRequestPasswordResetMutation,
  useResetPasswordMutation,
  useVerifyLoginOtpMutation,
  useWorkerLoginMutation,
  userFromLogin,
} from '../../store/auth.api';
import { AppRole, setCredentials } from '../../store/auth.slice';
import { useMobileSettings } from '../../settings/mobile-settings';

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
  const [otpChannel, setOtpChannel] = useState<'email' | 'phone'>('email');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpDestination, setOtpDestination] = useState('');
  const [developmentOtp, setDevelopmentOtp] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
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

  const [customerLogin, customerState] = useCustomerLoginMutation();
  const [workerLogin, workerState] = useWorkerLoginMutation();
  const [requestLoginOtp, requestOtpState] = useRequestLoginOtpMutation();
  const [verifyLoginOtp, verifyOtpState] = useVerifyLoginOtpMutation();
  const [registerCustomer, registerState] = useCustomerRegisterMutation();
  const [requestPasswordReset, requestResetState] =
    useRequestPasswordResetMutation();
  const [resetPassword, resetPasswordState] = useResetPasswordMutation();
  const isLoading =
    customerState.isLoading ||
    workerState.isLoading ||
    registerState.isLoading ||
    requestResetState.isLoading ||
    resetPasswordState.isLoading;
  const isOtpLoading = requestOtpState.isLoading || verifyOtpState.isLoading;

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
        setError('Profile photo must be 15 MB or smaller.');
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
    Alert.alert(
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
    setOtpDestination('');
    setDevelopmentOtp('');
    setResetCode('');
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
    if (!otpIdentifier.trim()) {
      setOtpIdentifierError('Enter your registered identifier.');
      setError(
        `Enter your registered ${
          otpChannel === 'email' ? 'email address' : 'phone number'
        }.`,
      );
      return;
    }
    setOtpIdentifierError('');

    try {
      const response = await requestLoginOtp({
        role,
        channel: otpChannel,
        identifier: otpIdentifier.trim(),
      }).unwrap();
      setOtpRequested(true);
      setOtpDestination(response.data.destination);
      setDevelopmentOtp(response.data.developmentOtp ?? '');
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
        channel: otpChannel,
        identifier: otpIdentifier.trim(),
        code: otpCode,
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
      setNotice(response.message);
    } catch (requestError) {
      setError(readError(requestError));
    }
  };

  const handleResetPassword = async () => {
    setError('');
    setNotice('');
    if (resetCode.length !== 6) {
      setResetCodeError('Enter the 6-digit code from your email.');
      setError('Enter the 6-digit code from your email.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 72) {
      setNewPasswordError('Choose a password between 8 and 72 characters.');
      setError('Choose a password between 8 and 72 characters.');
      return;
    }
    setResetCodeError('');
    setNewPasswordError('');

    try {
      const response = await resetPassword({
        email: email.trim().toLowerCase(),
        role,
        code: resetCode,
        newPassword,
      }).unwrap();
      setRecovering(false);
      setCodeSent(false);
      setResetCode('');
      setNewPassword('');
      setPassword('');
      setNotice(response.message);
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

  return (
      <Page contentStyle={styles.page}>
        <LinearGradient
          colors={[palette.primary, palette.primaryDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroTop}>
            <View style={styles.brand}>
              <Text style={styles.brandMark}>CW</Text>
              <Text style={styles.brandName}>CarWash</Text>
            </View>
            <Text style={styles.heroTag}>SECURE ACCESS</Text>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>
              {recovering
                ? codeSent
                  ? 'Set a new password'
                  : 'Reset password'
                : registering
                ? 'Create account'
                : 'Welcome back'}
            </Text>
            <Text style={styles.heroSubtitle}>
              {recovering
                ? codeSent
                  ? `Enter the code sent to ${email}`
                  : 'We will send a one-time reset code.'
                : role === 'CUSTOMER'
                ? 'Book a wash and keep every detail in one place.'
                : 'View assignments and update your work shifts.'}
            </Text>
          </View>
          <View style={styles.heroOrbOne} />
          <View style={styles.heroOrbTwo} />
        </LinearGradient>

        <View style={styles.roleSwitch}>
          {(['CUSTOMER', 'WORKER'] as const).map(option => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: role === option }}
              onPress={() => changeRole(option)}
              style={[
                styles.roleOption,
                role === option && styles.roleSelected,
              ]}
            >
              <Text
                style={[
                  styles.roleText,
                  role === option && styles.roleTextSelected,
                ]}
              >
                {option === 'CUSTOMER' ? 'Customer' : 'Worker'}
              </Text>
            </Pressable>
          ))}
        </View>

        {!recovering && !registering && (
          <View style={styles.loginMethodSwitch}>
            {(['password', 'otp'] as const).map(method => (
              <Pressable
                key={method}
                accessibilityRole="button"
                accessibilityState={{ selected: loginMethod === method }}
                onPress={() => {
                  setLoginMethod(method);
                  setOtpRequested(false);
                  setOtpCode('');
                  setError('');
                  setNotice('');
                }}
                style={[
                  styles.otpChannelOption,
                  loginMethod === method && styles.otpChannelSelected,
                ]}
              >
                <Text
                  style={[
                    styles.roleText,
                    loginMethod === method && styles.roleTextSelected,
                  ]}
                >
                  {method === 'password'
                    ? 'Email & password'
                    : 'Login with OTP'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Card style={styles.authCard}>
          <Text style={styles.cardLabel}>
            {recovering
              ? 'ACCOUNT RECOVERY'
              : registering
              ? 'YOUR DETAILS'
              : loginMethod === 'otp'
              ? 'OTP LOGIN'
              : 'SIGN IN'}
          </Text>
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
                        event.nativeEvent.error ||
                        'Image source is unavailable.'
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
                        event.nativeEvent.error ||
                        'Image source is unavailable.'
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
                <Pressable
                  accessibilityRole="button"
                  onPress={showProfileImageOptions}
                >
                  <Text style={styles.footerLink}>
                    {profileImagePreview
                      ? 'Change photo'
                      : 'Take or choose photo'}
                  </Text>
                </Pressable>
                {profileImagePreview ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setProfileImage(null);
                      setProfileImagePreview('');
                      setError('');
                    }}
                  >
                    <Text style={styles.profilePhotoRemove}>Remove photo</Text>
                  </Pressable>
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
              <View style={styles.otpChannelSwitch}>
                {(['email', 'phone'] as const).map(channel => (
                  <Pressable
                    key={channel}
                    accessibilityRole="button"
                    accessibilityState={{ selected: otpChannel === channel }}
                    onPress={() => {
                      setOtpChannel(channel);
                      setOtpRequested(false);
                      setOtpCode('');
                      setError('');
                      setNotice('');
                    }}
                    style={[
                      styles.otpChannelOption,
                      otpChannel === channel && styles.otpChannelSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.roleText,
                        otpChannel === channel && styles.roleTextSelected,
                      ]}
                    >
                      {channel === 'email' ? 'Email' : 'Phone'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextField
                accessibilityLabel={
                  otpChannel === 'email'
                    ? 'Registered email address'
                    : 'Registered phone number'
                }
                placeholder={
                  otpChannel === 'email'
                    ? 'Registered email address'
                    : 'Registered phone number'
                }
                value={otpIdentifier}
                onChangeText={value => {
                  setOtpIdentifier(value);
                  setOtpIdentifierError('');
                  setOtpRequested(false);
                  setOtpCode('');
                  setOtpDestination('');
                  setDevelopmentOtp('');
                }}
                autoCapitalize="none"
                autoComplete={otpChannel === 'email' ? 'email' : 'tel'}
                keyboardType={
                  otpChannel === 'email' ? 'email-address' : 'phone-pad'
                }
                invalid={Boolean(otpIdentifierError)}
                error={otpIdentifierError}
                textContentType={
                  otpChannel === 'email' ? 'emailAddress' : 'telephoneNumber'
                }
                returnKeyType="next"
              />
              {otpRequested && (
                <>
                  <Text style={styles.otpHint}>
                    OTP destination: {otpDestination}
                    {developmentOtp
                      ? ` - Development OTP: ${developmentOtp}`
                      : ''}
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
                  <Pressable
                    accessibilityRole="button"
                    disabled={isOtpLoading}
                    onPress={handleRequestLoginOtp}
                  >
                    <Text style={styles.footerLink}>Resend OTP</Text>
                  </Pressable>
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
          {recovering && codeSent ? (
            <>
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
                returnKeyType="next"
              />
              <TextField
                accessibilityLabel="New password"
                placeholder="New password (8+ characters)"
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
                ? codeSent
                  ? 'Reset password'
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
                ? codeSent
                  ? handleResetPassword
                  : handleRequestReset
                : loginMethod === 'otp' && !registering
                ? otpRequested
                  ? handleVerifyLoginOtp
                  : handleRequestLoginOtp
                : handleSubmit
            }
            disabled={isLoading || isOtpLoading}
          />
        </Card>

        {recovering ? (
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setRecovering(false);
                setCodeSent(false);
                setError('');
                setNotice('');
              }}
            >
              <Text style={styles.footerLink}>Return to sign in</Text>
            </Pressable>
            {codeSent ? (
              <Pressable
                accessibilityRole="button"
                disabled={isLoading}
                onPress={handleRequestReset}
              >
                <Text style={styles.footerLink}>Resend code</Text>
              </Pressable>
            ) : null}
          </View>
        ) : role === 'CUSTOMER' ? (
          <View style={styles.footer}>
            <Text style={styles.footer}>
              {registering ? 'Already have an account?' : 'New to CarWash?'}
            </Text>
            <Pressable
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
            </Pressable>
            {!registering && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setRecovering(true);
                  setError('');
                  setNotice('');
                }}
              >
                <Text style={styles.footerLink}>Forgot password?</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.footer}>
            <InfoMessage text="Worker accounts are created by your administrator." />
            {!registering && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setRecovering(true);
                  setError('');
                  setNotice('');
                }}
              >
                <Text style={styles.footerLink}>Forgot password?</Text>
              </Pressable>
            )}
          </View>
        )}
      </Page>
  );
};

const styles = StyleSheet.create({
<<<<<<< HEAD
  page: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    paddingVertical: 12,
    paddingBottom: 24,
  },
  authCard: {
    padding: 16,
    gap: 11,
    borderRadius: 12,
  },
  cardLabel: {
    marginBottom: 1,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: colors.primary,
  },
  hero: {
    minHeight: 178,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderRadius: 12,
    padding: 18,
    marginBottom: 12,
  },
  heroTop: {
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
=======
  page: { flexGrow: 1, justifyContent: 'center', paddingVertical: 40 },
>>>>>>> 85c1ddb (new_Changes)
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandMark: {
    width: 38,
    height: 38,
    lineHeight: 38,
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
  },
  brandName: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  heroTag: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.78)',
  },
  heroCopy: {
    zIndex: 2,
    maxWidth: '82%',
  },
  heroTitle: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: '#FFFFFF',
  },
  heroSubtitle: {
    marginTop: 5,
    maxWidth: 300,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.82)',
  },
  heroOrbOne: {
    position: 'absolute',
    right: -28,
    bottom: -46,
    width: 150,
    height: 150,
    borderRadius: 12,
    borderWidth: 24,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  heroOrbTwo: {
    position: 'absolute',
    right: 74,
    top: -58,
    width: 112,
    height: 112,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.045)',
  },
  profilePhotoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  profilePhoto: { width: 64, height: 64, borderRadius: 12 },
  profilePhotoPlaceholder: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  profilePhotoInitial: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
  },
  profilePhotoCopy: { flex: 1, gap: 4 },
  profilePhotoTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  profilePhotoHint: { fontSize: 12, color: colors.muted },
  profilePhotoRemove: { fontSize: 13, fontWeight: '700', color: colors.danger },
  roleSwitch: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: '#E8EEF1',
  },
  roleOption: { flex: 1, alignItems: 'center', paddingVertical: 11 },
  roleSelected: {
    backgroundColor: colors.surface,
    borderRadius: 10,
  },
  roleText: { fontSize: 14, fontWeight: '600', color: colors.muted },
  roleTextSelected: { color: colors.primaryDark },
  loginMethodSwitch: {
    flexDirection: 'row',
    marginBottom: 14,
    padding: 4,
    borderRadius: 12,
    backgroundColor: '#E8EEF1',
  },
  otpChannelSwitch: { flexDirection: 'row', gap: 8 },
  otpChannelOption: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  otpChannelSelected: {
    backgroundColor: colors.surface,
    borderRadius: 10,
  },
  otpHint: { fontSize: 13, color: colors.muted },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  footerText: { color: colors.muted, fontSize: 14 },
  footerLink: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
});

export default AuthScreen;
