import { baseApi } from "../../api/baseApi";

const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    requestLoginOtp: builder.mutation<
      {
        success: boolean;
        message: string;
        data: { destination: string; developmentOtp?: string };
      },
      {
        role: "admin" | "customer" | "worker";
        channel: "email" | "phone";
        identifier: string;
      }
    >({
      query: (body) => ({
        url: "/auth/otp/request",
        method: "POST",
        body,
      }),
    }),

    verifyLoginOtp: builder.mutation<
      { success: boolean; message: string; data: { accessToken: string } },
      {
        role: "admin" | "customer" | "worker";
        channel: "email" | "phone";
        identifier: string;
        code: string;
      }
    >({
      query: (body) => ({
        url: "/auth/otp/verify",
        method: "POST",
        body,
      }),
    }),

    forgotPassword: builder.mutation<
      { success: boolean; message: string },
      { email: string; role: "ADMIN" | "SUPER_ADMIN" | "CUSTOMER" | "WORKER" }
    >({
      query: (body) => ({
        url: "/auth/password/forgot",
        method: "POST",
        body,
      }),
    }),

    resetPassword: builder.mutation<
      { success: boolean; message: string },
      {
        email: string;
        role: "ADMIN" | "SUPER_ADMIN" | "CUSTOMER" | "WORKER";
        code: string;
        newPassword: string;
      }
    >({
      query: (body) => ({
        url: "/auth/password/reset",
        method: "POST",
        body,
      }),
    }),

    login: builder.mutation({
      query: (userInfo) => ({
        url: "/auth/login",
        method: "POST",
        body: userInfo,
      }),
    }),

    superAdminLogin: builder.mutation<
      { success: boolean; message: string; data: { accessToken: string; refreshToken: string } },
      { email: string; password: string }
    >({
      query: (body) => ({
        url: "/auth/super-admin/login",
        method: "POST",
        body,
      }),
    }),

    superAdminBootstrapStatus: builder.query<
      {
        success: boolean;
        message: string;
        data: {
          registrationOpen: boolean;
          reason: "setup-secret-not-configured" | "already-registered" | "ready";
        };
      },
      void
    >({
      query: () => ({ url: "/auth/super-admin/bootstrap-status" }),
    }),

    registerSuperAdmin: builder.mutation<
      { success: boolean; message: string; data: { accessToken: string; refreshToken: string } },
      {
        name: string;
        email: string;
        phone: string;
        password: string;
        setupSecret: string;
        profileImage?: {
          image: string;
          mimeType: "image/jpeg" | "image/png" | "image/webp";
        };
      }
    >({
      query: (body) => ({
        url: "/auth/super-admin/register",
        method: "POST",
        body,
      }),
    }),

    workerLogin: builder.mutation({
      query: (userInfo) => ({
        url: "/workers/login",
        method: "POST",
        body: userInfo,
      }),
    }),

    customerLogin: builder.mutation({
      query: (data) => ({
        url: "/customers/login",
        method: "POST",
        body: data,
      }),
    }),

    CreateUser: builder.mutation({
      query: (userInfo) => ({
        url: "/auth/signup",
        method: "POST",
        body: userInfo,
      }),
      invalidatesTags: ["AdminUsers", "PlatformOverview", "AuditLogs"],
    }),
  }),
});

export const {
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useLoginMutation,
  useSuperAdminLoginMutation,
  useSuperAdminBootstrapStatusQuery,
  useRegisterSuperAdminMutation,
  useRequestLoginOtpMutation,
  useVerifyLoginOtpMutation,
  useWorkerLoginMutation,
  useCreateUserMutation,
  useCustomerLoginMutation,
} = authApi;
