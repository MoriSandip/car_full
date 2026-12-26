import { baseApi } from "@/redux/api/baseApi";

 
export type WashService = {
  _id: string;
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
  requiresWater?: boolean;
  status: "Active" | "Inactive";
};

export type WashServicePriceAudit = {
  _id: string;
  previousPrice: number;
  newPrice: number;
  createdAt: string;
  changedBy?: { name?: string; email?: string };
};

type ListResponse = {
  data: WashService[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPage: number;
    totalPages?: number;
  };
};

type WashServicePayload = {
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
  requiresWater: boolean;
  status: "Active" | "Inactive";
};

export const washServiceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWashServices: builder.query<
      ListResponse,
      {
        searchTerm?: string;
        page?: number;
        limit?: number;
        status?: string;
        societyId?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/wash-services",
        method: "GET",
        params: params || {},
      }),
      providesTags: ["WashService"],
    }),

    getWashServiceStats: builder.query<
      { data: { total: number; active: number; inactive: number; totalValue: number } },
      void
    >({
      query: () => ({
        url: "/wash-services/stats",
        method: "GET",
      }),
      providesTags: ["WashService"],
    }),

    getWashServicePriceHistory: builder.query<
      { data: WashServicePriceAudit[] },
      string
    >({
      query: (id) => ({ url: `/wash-services/${id}/price-history` }),
      providesTags: ["WashService"],
    }),

    createWashService: builder.mutation<
      { data: WashService },
      WashServicePayload
    >({
      query: (body) => ({
        url: "/wash-services",
        method: "POST",
        body,
      }),
      invalidatesTags: ["WashService"],
    }),

    updateWashService: builder.mutation<
      { data: WashService },
      { id: string; body: Partial<WashServicePayload> }
    >({
      query: ({ id, body }) => ({
        url: `/wash-services/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["WashService"],
    }),

    deleteWashService: builder.mutation<
      { data: WashService },
      string
    >({
      query: (id) => ({
        url: `/wash-services/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["WashService"],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetWashServicesQuery,
  useLazyGetWashServicesQuery,
  useGetWashServiceStatsQuery,
  useGetWashServicePriceHistoryQuery,
  useCreateWashServiceMutation,
  useUpdateWashServiceMutation,
  useDeleteWashServiceMutation,
} = washServiceApi;
