import { configureStore } from '@reduxjs/toolkit';
import authReducer, { AUTH_TOKEN_STORAGE_KEY } from './features/auth/authSlice';
import {
  baseApi,
  SUPPORT_SESSION_STORAGE_KEY,
} from './api/baseApi';

export const store = configureStore({
  reducer: {
    [baseApi.reducerPath]: baseApi.reducer,
    auth: authReducer,
  },
  middleware: (getDefaultMiddlewares) =>
    getDefaultMiddlewares().concat(baseApi.middleware),
});

let previousToken = store.getState().auth.token;
store.subscribe(() => {
  const token = store.getState().auth.token;
  if (token === previousToken) return;

  previousToken = token;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      window.sessionStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
    }
  } catch (error) {
    console.error("Unable to save the authentication session.", error);
  }
});

// Infer the `RootState` and `AppDispatch` types from the store itself
export type RootState = ReturnType<typeof store.getState>;
// Inferred type: {posts: PostsState, comments: CommentsState, users: UsersState}
export type AppDispatch = typeof store.dispatch;
