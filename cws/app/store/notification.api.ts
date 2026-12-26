import { api } from './api';

export type AppNotification = {
  _id: string;
  type: string;
  title: string;
  body: string;
  actorId?: string;
  actorRole: string;
  recipientId: string;
  recipientRole: string;
  referenceId?: string;
  referenceType?: string;
  action: string;
  deepLink?: string;
  readAt?: string | null;
  createdAt: string;
};

type ApiEnvelope<T> = { success: boolean; data: T };
type NotificationList = {
  notifications: AppNotification[];
  unreadCount: number;
  meta: { page: number; limit: number; total: number; totalPages: number };
};

export const notificationApi = api.injectEndpoints({
  endpoints: builder => ({
    getNotifications: builder.query<
      ApiEnvelope<NotificationList>,
      { page?: number; limit?: number; unreadOnly?: boolean } | void
    >({
      query: (params = {}) => ({
        url: '/notifications',
        params: {
          ...(params?.page ? { page: params.page } : {}),
          ...(params?.limit ? { limit: params.limit } : {}),
          ...(params?.unreadOnly ? { unreadOnly: true } : {}),
        },
      }),
      providesTags: ['Notifications'],
    }),
    registerPushDevice: builder.mutation<
      ApiEnvelope<null>,
      { token: string; platform: 'android' | 'ios'; deviceId: string }
    >({
      query: body => ({
        url: '/notifications/devices',
        method: 'POST',
        body,
      }),
    }),
    removePushDevice: builder.mutation<
      ApiEnvelope<null>,
      { token?: string } | void
    >({
      query: body => ({
        url: '/notifications/devices',
        method: 'DELETE',
        ...(body ? { body } : {}),
      }),
    }),
    markNotificationRead: builder.mutation<
      ApiEnvelope<AppNotification>,
      string
    >({
      query: id => ({
        url: `/notifications/${id}/read`,
        method: 'PATCH',
      }),
      invalidatesTags: ['Notifications'],
    }),
    markAllNotificationsRead: builder.mutation<ApiEnvelope<null>, void>({
      query: () => ({ url: '/notifications/read-all', method: 'PATCH' }),
      invalidatesTags: ['Notifications'],
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useRegisterPushDeviceMutation,
  useRemovePushDeviceMutation,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationApi;
