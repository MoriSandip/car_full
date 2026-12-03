import { createSlice } from "@reduxjs/toolkit";
import { RootState } from "../../store";
import { verifyToken, type CustomJwtPayload } from "@/utils/VeryfiedToken";

export const AUTH_TOKEN_STORAGE_KEY = "car-wash-auth-token";

export type TUser = {
  userId: string;
  role: string;
  imageUrl: string;
  email: string;
  iat: number;
  exp: number;
};

type TAuthState = {
  user: null | TUser;
  token: null | string;
};

const emptyAuthState: TAuthState = {
  user: null,
  token: null,
};

const clearSavedToken = () => {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch (error) {
    console.error("Unable to clear the saved authentication session.", error);
  }
};

const getInitialState = (): TAuthState => {
  if (typeof window === "undefined") return emptyAuthState;

  let token: string | null;
  try {
    token = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch (error) {
    console.error("Unable to restore the saved authentication session.", error);
    return emptyAuthState;
  }

  if (!token) return emptyAuthState;

  let user: CustomJwtPayload;
  try {
    user = verifyToken(token);
  } catch {
    clearSavedToken();
    return emptyAuthState;
  }

  if (user.exp !== undefined && user.exp * 1000 <= Date.now()) {
    clearSavedToken();
    return emptyAuthState;
  }

  return { user: user as TUser, token };
};

const authSlice = createSlice({
  name: "auth",
  initialState: getInitialState,
  reducers: {
    setUser: (state, action) => {
      const { user, token } = action.payload;
      state.user = user;
      state.token = token;
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
    },
  },
});

export const { setUser, logout } = authSlice.actions;

export default authSlice.reducer;

export const useCurrentToken = (state: RootState) => state.auth.token;
export const selectCurrentUser = (state: RootState) => state.auth.user;
