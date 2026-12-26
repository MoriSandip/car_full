import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { RootState } from './store';
import { API_BASE_URL } from '../config/api';
import { clearCredentials } from './auth.slice';
import {
  beginApiRequest,
  requiresApiConfirmation,
  requestApiConfirmation,
} from './request-ui';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.token;
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
    headers.set('x-client-platform', 'mobile');
    headers.set('ngrok-skip-browser-warning', 'true');
    return headers;
  },
});

const responseMessage = (value: unknown) => {
  if (!value || typeof value !== 'object' || !('message' in value)) {
    return undefined;
  }
  const { message } = value;
  return typeof message === 'string' && message.trim() ? message : undefined;
};

const uploadTimeoutEndpoints = new Set([
  'uploadImage',
  'customerRegister',
  'punchAttendance',
  'updateCleaningProgress',
]);

export const api = createApi({
  reducerPath: 'api',
  baseQuery: async (args, apiContext, extraOptions) => {
    if (!API_BASE_URL) {
      return {
        error: {
          status: 'CUSTOM_ERROR' as const,
          error: 'API_ORIGIN_NOT_CONFIGURED',
          data: {
            message:
              'Set the mobile app apiOrigin in app.json to the deployed HTTPS API.',
          },
        },
      };
    }

    const needsConfirmation =
      apiContext.type === 'mutation' &&
      requiresApiConfirmation(apiContext.endpoint);
    if (needsConfirmation) {
      const confirmed = await requestApiConfirmation(apiContext.endpoint);
      if (!confirmed) {
        return {
          error: {
            status: 'CUSTOM_ERROR' as const,
            error: 'ACTION_CANCELLED',
            data: { code: 'ACTION_CANCELLED', message: 'Action cancelled.' },
          },
        };
      }
    }

    const isActivityPageView =
      apiContext.endpoint === 'recordActivityPageView';
    const finishRequest =
      apiContext.type === 'mutation' && !isActivityPageView
        ? beginApiRequest()
        : undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const requestTimeoutMs = uploadTimeoutEndpoints.has(apiContext.endpoint)
      ? 60_000
      : 15_000;
    try {
      const executeRequest = async () => {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = undefined;
        }
        const request = rawBaseQuery(args, apiContext, extraOptions);
        const timeout = new Promise<Awaited<typeof request>>(resolve => {
          timeoutId = setTimeout(() => {
            apiContext.abort('Request timed out');
            resolve({
              error: {
                status: 'CUSTOM_ERROR',
                error: 'Request timed out',
                data: { message: 'The request timed out. Please try again.' },
              },
            });
          }, requestTimeoutMs);
        });
        return Promise.race([request, timeout]);
      };

      let response = await executeRequest();
      if (
        apiContext.type === 'query' &&
        response.error?.status === 'FETCH_ERROR'
      ) {
        response = await executeRequest();
      }
      if (response.error?.status === 401) {
        const state = apiContext.getState() as RootState;
        if (state.auth.token) {
          apiContext.dispatch(clearCredentials());
          apiContext.dispatch(api.util.resetApiState());
        }
      }
      if (finishRequest) {
        const errorMessage =
          response.error && 'data' in response.error
            ? responseMessage(response.error.data)
            : undefined;
        const successMessage = responseMessage(
          !response.error ? response.data : undefined,
        );
        finishRequest({
          success: !response.error,
          title: response.error ? 'Action failed' : 'Action completed',
          message:
            errorMessage ||
            successMessage ||
            (response.error
              ? 'The action could not be completed. Please try again.'
              : 'Your changes have been saved successfully.'),
        });
      }
      return response;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      finishRequest?.();
    }
  },
  tagTypes: [
    'Bookings',
    'Cars',
    'Flats',
    'Societies',
    'Services',
    'Slots',
    'Profile',
    'Attendance',
    'WorkerShifts',
    'Memberships',
    'Plans',
    'Offers',
    'LeaveRequests',
    'Payroll',
    'Wallet',
    'PaymentTransactions',
    'Complaints',
    'Notifications',
  ],
  endpoints: () => ({}),
});
