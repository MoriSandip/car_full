import { baseApi } from "@/redux/api/baseApi";

export type ComplimentaryWashService = {
  _id: string;
  name: string;
  description?: string;
  durationMinutes: number;
  requiresWater: boolean;
  status: "Active" | "Inactive";
};

export type ComplimentaryWashServicePayload = {
  name: string;
  description?: string;
  durationMinutes: number;
  requiresWater: boolean;
  status: "Active" | "Inactive";
};

type ListResponse = {
  data: ComplimentaryWashService[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPage: number;
  };
};

export const complimentaryWashServiceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getComplimentaryWashServices: builder.query<
      ListResponse,
      {
        searchTerm?: string;
        page?: number;
        limit?: number;
        status?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/complimentary-wash-services",
        method: "GET",
        params: params || {},
      }),
      providesTags: ["ComplimentaryWashService"],
    }),

    createComplimentaryWashService: builder.mutation<
      { data: ComplimentaryWashService },
      ComplimentaryWashServicePayload
    >({
      query: (body) => ({
        url: "/complimentary-wash-services",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ComplimentaryWashService"],
    }),

    updateComplimentaryWashService: builder.mutation<
      { data: ComplimentaryWashService },
      { id: string; body: Partial<ComplimentaryWashServicePayload> }
    >({
      query: ({ id, body }) => ({
        url: `/complimentary-wash-services/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["ComplimentaryWashService"],
    }),

    deleteComplimentaryWashService: builder.mutation<
      { data: ComplimentaryWashService },
      string
    >({
      query: (id) => ({
        url: `/complimentary-wash-services/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["ComplimentaryWashService"],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetComplimentaryWashServicesQuery,
  useCreateComplimentaryWashServiceMutation,
  useUpdateComplimentaryWashServiceMutation,
  useDeleteComplimentaryWashServiceMutation,
} = complimentaryWashServiceApi;
