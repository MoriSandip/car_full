import {baseApi} from "@/redux/api/baseApi";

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

type ApiEnvelope<T> = {success: boolean; data: T};
type NotificationList = {
  notifications: AppNotification[];
  unreadCount: number;
  meta: {page: number; limit: number; total: number; totalPages: number};
};

export const notificationApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifications: builder.query<
      ApiEnvelope<NotificationList>,
      {page: number; limit: number}
    >({
      query: (params) => ({url: "/notifications", params}),
      providesTags: ["Notifications"],
    }),
    registerWebNotificationDevice: builder.mutation<
      ApiEnvelope<null>,
      {token: string; deviceId: string}
    >({
      query: (body) => ({
        url: "/notifications/devices",
        method: "POST",
        body: {...body, platform: "web"},
      }),
    }),
    removeWebNotificationDevice: builder.mutation<
      ApiEnvelope<null>,
      {token?: string}
    >({
      query: (body) => ({
        url: "/notifications/devices",
        method: "DELETE",
        body,
      }),
    }),
    markNotificationRead: builder.mutation<
      ApiEnvelope<AppNotification>,
      string
    >({
      query: (id) => ({
        url: `/notifications/${id}/read`,
        method: "PATCH",
      }),
      invalidatesTags: ["Notifications"],
    }),
    markAllNotificationsRead: builder.mutation<ApiEnvelope<null>, void>({
      query: () => ({url: "/notifications/read-all", method: "PATCH"}),
      invalidatesTags: ["Notifications"],
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useRegisterWebNotificationDeviceMutation,
  useRemoveWebNotificationDeviceMutation,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationApi;
