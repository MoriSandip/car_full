import { baseApi } from "../../api/baseApi";
import type { User } from "@/types/ServiceType";

type UserListQuery = {
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: "asc" | "desc";
};

const userApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAllUser: builder.query<
      {
        success: boolean;
        data: User[];
        meta?: { page: number; limit: number; total: number; totalPages: number };
      },
      UserListQuery | void
    >({
      query: (params) => ({
        url: `/user`,
        method: "GET",
        params: params || undefined,
      }),
      providesTags: ["user"],
    }),
    UpdateUser: builder.mutation({
      query: (data) => {
        return {
          url: `/user/${data.id}`,
          method: "PATCH",
          body: data.updateData,
        };
      },
      invalidatesTags: ["user"],
    }),
  }),
});

export const { useGetAllUserQuery, useUpdateUserMutation } = userApi;
