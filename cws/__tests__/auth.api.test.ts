import {configureStore} from '@reduxjs/toolkit';
import authReducer, {setCredentials} from '../app/store/auth.slice';
import {api} from '../app/store/api';
import {authApi, userFromLogin} from '../app/store/auth.api';
import {customerApi} from '../app/store/customer.api';

const createTestStore = () =>
  configureStore({
    reducer: {
      auth: authReducer,
      [api.reducerPath]: api.reducer,
    },
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware().concat(api.middleware),
    enhancers: getDefaultEnhancers =>
      getDefaultEnhancers({autoBatch: false}),
  });

describe('mobile authentication API', () => {
  let store: ReturnType<typeof createTestStore>;
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    store = createTestStore();
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    store.dispatch(api.util.resetApiState());
    fetchMock.mockRestore();
  });

  it('saves a customer session directly after a successful password login', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: 'customer-test-token',
              customer: {
                _id: 'customer-1',
                name: 'Test Customer',
                email: 'customer@example.com',
                phone: '1234567890',
              },
            },
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              _id: 'customer-1',
              name: 'Test Customer',
              email: 'customer@example.com',
              phone: '1234567890',
            },
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      );

    const loginRequest = store.dispatch(
      authApi.endpoints.customerLogin.initiate({
        email: 'customer@example.com',
        password: 'test-password',
      }),
    );
    const login = await loginRequest.unwrap();
    store.dispatch(setCredentials(userFromLogin(login, 'CUSTOMER')));
    const profileQuery = store.dispatch(
      customerApi.endpoints.getCustomerProfile.initiate(),
    );
    await profileQuery.unwrap();
    profileQuery.unsubscribe();

    const [loginFetchRequest, profileRequest] = fetchMock.mock.calls.map(
      ([request]) => request as Request,
    );

    expect(loginFetchRequest.url).toBe(
      'https://craftsman-transpose-simple.ngrok-free.dev/api/v1/customers/login',
    );
    expect(loginFetchRequest.method).toBe('POST');
    expect(profileRequest.url).toContain('/api/v1/customers/me');
    expect(profileRequest.headers.get('authorization')).toBe(
      'Bearer customer-test-token',
    );
  });

  it('calls worker login using the worker endpoint', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: 'worker-test-token',
            worker: {
              _id: 'worker-1',
              name: 'Test Worker',
              email: 'worker@example.com',
              phone: '1234567890',
            },
          },
        }),
        {status: 200, headers: {'content-type': 'application/json'}},
      ),
    );

    const loginRequest = store.dispatch(
      authApi.endpoints.workerLogin.initiate({
        email: 'worker@example.com',
        password: 'test-password',
      }),
    );
    const response = await loginRequest.unwrap();
    expect(response.data.accessToken).toBe('worker-test-token');

    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.url).toContain('/api/v1/workers/login');
    expect(request.method).toBe('POST');
  });

  it('requests and verifies an email OTP for a customer', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            message: 'If an active account matches that email, a verification code has been sent.',
            data: {},
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: 'customer-otp-token',
              customer: {
                _id: 'customer-1',
                name: 'Test Customer',
                email: 'customer@example.com',
                phone: '1234567890',
              },
            },
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      );

    await store
      .dispatch(
        authApi.endpoints.requestLoginOtp.initiate({
          role: 'CUSTOMER',
          email: 'customer@example.com',
        }),
      )
      .unwrap();
    const login = await store
      .dispatch(
        authApi.endpoints.verifyLoginOtp.initiate({
          role: 'CUSTOMER',
          email: 'customer@example.com',
          otp: '123456',
        }),
      )
      .unwrap();
    expect(userFromLogin(login, 'CUSTOMER').token).toBe(
      'customer-otp-token',
    );

    const [requestOtp, verifyOtp] = fetchMock.mock.calls.map(
      ([request]) => request as Request,
    );
    expect(requestOtp.url).toContain('/api/v1/auth/email/send-otp');
    expect(await requestOtp.clone().json()).toEqual({
      email: 'customer@example.com',
      role: 'customer',
    });
    expect(verifyOtp.url).toContain('/api/v1/auth/email/verify-otp');
    expect(await verifyOtp.clone().json()).toEqual({
      email: 'customer@example.com',
      otp: '123456',
      role: 'customer',
    });
  });

  it('verifies a recovery OTP before submitting a single-use reset token', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            message: 'If an active account matches those details, a reset code has been sent.',
            data: null,
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {resetToken: 'one-time-reset-token', expiresAt: '2026-12-14T20:00:00.000Z'},
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({success: true, message: 'Password changed.'}),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      );

    await store
      .dispatch(
        authApi.endpoints.requestPasswordReset.initiate({
          email: 'customer@example.com',
          role: 'CUSTOMER',
        }),
      )
      .unwrap();
    const verification = await store
      .dispatch(
        authApi.endpoints.verifyPasswordOtp.initiate({
          email: 'customer@example.com',
          role: 'CUSTOMER',
          otp: '123456',
        }),
      )
      .unwrap();
    await store
      .dispatch(
        authApi.endpoints.resetPassword.initiate({
          resetToken: verification.data.resetToken,
          newPassword: 'SecurePassword123',
          confirmPassword: 'SecurePassword123',
        }),
      )
      .unwrap();

    const [requestOtp, verifyOtp, reset] = fetchMock.mock.calls.map(
      ([request]) => request as Request,
    );
    expect(requestOtp.url).toContain('/api/v1/auth/password/forgot-otp');
    expect(verifyOtp.url).toContain('/api/v1/auth/password/verify-otp');
    expect(await verifyOtp.clone().json()).toEqual({
      email: 'customer@example.com',
      role: 'CUSTOMER',
      otp: '123456',
    });
    expect(reset.url).toContain('/api/v1/auth/password/reset');
    expect(await reset.clone().json()).toEqual({
      resetToken: 'one-time-reset-token',
      newPassword: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    });
  });
});
