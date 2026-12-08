import { baseApi } from "../../api/baseApi";
import type { TMeta, TService } from "@/types/ServiceType";
export type TQueryParam = {
  name: string;
  value?: boolean | React.Key;
};

export type TServiceListParams = {
  searchTerm?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
};

type TServiceListResponse = {
  data?: {
    result?: TService[];
    meta?: TMeta;
  };
};

const ServiceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    CreateService: builder.mutation({
      query: (userInfo) => ({
        url: "/services",
        method: "POST",
        body: userInfo,
      }),

      invalidatesTags: ["service"],
    }),
    getService: builder.query<TServiceListResponse, TServiceListParams | TQueryParam[] | void>({
      query: (args) => {
        const params = new URLSearchParams();
        if (Array.isArray(args)) {
          args.forEach((item: TQueryParam) => {
            if (item.value !== undefined && item.value !== "") {
              params.append(item.name, String(item.value));
            }
          });
        } else if (args) {
          Object.entries(args).forEach(([name, value]) => {
            if (value !== undefined && value !== "") {
              params.append(name, String(value));
            }
          });
        }
        return {
          url: "/services",
          method: "GET",
          params: params,
        };
      },
      providesTags: ["service"],
    }),

    UpdateService: builder.mutation({
      query: (userInfo) => {
        return {
          url: `/services/${userInfo._id}`,
          method: "PUT",
          body: userInfo.data,
        };
      },
      invalidatesTags: ["service", "services"],
    }),
     DeleteService: builder.mutation({
      query: (id: string) => ({
        url: `/services/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["service", "services"],
    }),
    getSingleService: builder.query({
      query: (id) => ({
        url: `/services/${id}`,
        method: "GET",
      }),
    }),
  }),
});

export const {
  useGetServiceQuery,
  useLazyGetServiceQuery,
  useGetSingleServiceQuery,
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useDeleteServiceMutation
} = ServiceApi;
