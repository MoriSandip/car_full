import { baseApi } from '@/redux/api/baseApi';

export type TCustomer = {
  _id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  imageUrl?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'DELETED';
  createdAt?: string;
  updatedAt?: string;
};

export type TCustomerRegisterPayload = {
  name: string;
  email: string;
  phone: string;
  password: string;
  address?: string;
  companyId?: string;
  profileImage?: {
    image: string;
    mimeType: "image/jpeg" | "image/png" | "image/webp";
  };
};

export type TCustomerLoginPayload = {
  email: string;
  password: string;
};

export type TCustomerPayload = Omit<
  TCustomerRegisterPayload,
  "password" | "address"
> & {
  password?: string;
  address?: string;
  status?: TCustomer["status"];
};

export type TCustomerListParams = {
  page: number;
  limit: number;
  search?: string;
  status?: TCustomer["status"];
  sortBy: string;
  sortOrder: "asc" | "desc";
};

export type TCustomerPageResponse = {
  result: TCustomer[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    allTotal: number;
    active: number;
    inactive: number;
  };
};

type TApiResponse<T> = {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
};

type TCustomerLoginResponse = {
  accessToken: string;
  customer: TCustomer;
};

export const customerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCustomers: builder.query<TCustomer[], void>({
      query: () => ({
        url: "/customers",
        method: "GET",
      }),
      transformResponse: (response: unknown): TCustomer[] => {
        const data =
          typeof response === "object" && response !== null && "data" in response
            ? response.data
            : undefined;
        if (!Array.isArray(data)) {
          throw new Error("The customer list response was invalid.");
        }
        return data as TCustomer[];
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ _id }) => ({
                type: "Customer" as const,
                id: _id,
              })),
              { type: "Customer" as const, id: "LIST" },
            ]
          : [{ type: "Customer" as const, id: "LIST" }],
    }),

    getCustomersPage: builder.query<TCustomerPageResponse, TCustomerListParams>({
      query: (params) => ({
        url: "/customers",
        method: "GET",
        params,
      }),
      transformResponse: (response: unknown): TCustomerPageResponse => {
        const data =
          typeof response === "object" && response !== null && "data" in response
            ? response.data
            : undefined;
        if (
          !data ||
          typeof data !== "object" ||
          !("result" in data) ||
          !Array.isArray(data.result) ||
          !("meta" in data)
        ) {
          throw new Error("The paginated customer list response was invalid.");
        }
        return data as TCustomerPageResponse;
      },
      providesTags: (result) =>
        result
          ? [
              ...result.result.map(({ _id }) => ({
                type: "Customer" as const,
                id: _id,
              })),
              { type: "Customer" as const, id: "LIST" },
            ]
          : [{ type: "Customer" as const, id: "LIST" }],
    }),

    createCustomer: builder.mutation<
      TApiResponse<TCustomer>,
      TCustomerRegisterPayload & { status?: TCustomer["status"] }
    >({
      query: (body) => ({
        url: "/customers",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Customer", id: "LIST" }],
    }),

    updateCustomer: builder.mutation<
      TApiResponse<TCustomer>,
      { id: string; data: Partial<TCustomerPayload> }
    >({
      query: ({ id, data }) => ({
        url: `/customers/${id}`,
        method: "PATCH",
        body: data,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Customer", id },
        { type: "Customer", id: "LIST" },
      ],
    }),

    deleteCustomer: builder.mutation<TApiResponse<TCustomer>, string>({
      query: (id) => ({
        url: `/customers/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Customer", id },
        { type: "Customer", id: "LIST" },
      ],
    }),

    registerCustomer: builder.mutation<
      TApiResponse<TCustomer>,
      TCustomerRegisterPayload
    >({
      query: (body) => ({
        url: '/customers/register',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Customer'],
    }),
    getPublicCompanies: builder.query<
      {
        success: boolean;
        message: string;
        data: Array<{ _id: string; name: string; city: string }>;
      },
      void
    >({
      query: () => ({ url: "/companies/public" }),
    }),
    getPublicCompanyBranding: builder.query<
      {
        success: boolean;
        message: string;
        data: {
          companyId: string;
          companyName: string;
          branding: {
            logoUrl?: string;
            appName?: string;
            supportEmail?: string;
            supportPhone?: string;
          };
        };
      },
      string
    >({
      query: (companyId) => ({
        url: "/companies/branding",
        params: { companyId },
      }),
    }),

    customerLogin: builder.mutation<
      TApiResponse<TCustomerLoginResponse>,
      TCustomerLoginPayload
    >({
      query: (body) => ({
        url: '/customers/login',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Customer'],
    }),

    getMyCustomerProfile: builder.query<TApiResponse<TCustomer>, void>({
      query: () => ({
        url: '/customers/me',
        method: 'GET',
      }),
      providesTags: ['Customer'],
    }),
    updateMyCustomerProfile: builder.mutation<
      TApiResponse<TCustomer>,
      Partial<Pick<TCustomer, 'name' | 'email' | 'phone' | 'address' | 'imageUrl'>>
    >({
      query: (body) => ({
        url: '/customers/me',
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Customer'],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetCustomersQuery,
  useGetCustomersPageQuery,
  useLazyGetCustomersPageQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useDeleteCustomerMutation,
  useRegisterCustomerMutation,
  useGetPublicCompaniesQuery,
  useGetPublicCompanyBrandingQuery,
  useCustomerLoginMutation,
  useGetMyCustomerProfileQuery,
  useUpdateMyCustomerProfileMutation,
} = customerApi;