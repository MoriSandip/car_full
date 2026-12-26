import {api} from './api';

type ApiResponse<T> = {success: boolean; data: T};

export const activityApi = api.injectEndpoints({
  endpoints: builder => ({
    recordActivityPageView: builder.mutation<ApiResponse<null>, {path: string}>({
      query: body => ({
        url: '/activity/page-view',
        method: 'POST',
        body,
      }),
    }),
  }),
});
