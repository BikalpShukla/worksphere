import {
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";

import type {
  AuthState,
  AuthSession,
} from "@/types/auth.types";

const initialState: AuthState = {
  user: null,
  sessionId: null,
  accessToken: null,
  expiresAt: null,
  status: "initializing",
  error: null,
};

interface SetSessionPayload {
  session: AuthSession;
  expiresAt: number;
}

const authSlice = createSlice({
  name: "auth",

  initialState,

  reducers: {
    setSession(
      state,
      action: PayloadAction<SetSessionPayload>
    ) {
      const { session, expiresAt } = action.payload;

      state.user = session.user;
      state.sessionId = session.sessionId;
      state.accessToken = session.accessToken;
      state.expiresAt = expiresAt;
      state.status = "authenticated";
      state.error = null;
    },

    clearSession(state) {
      state.user = null;
      state.sessionId = null;
      state.accessToken = null;
      state.expiresAt = null;
      state.status = "unauthenticated";
      state.error = null;
    },

    setAuthUnavailable(
      state,
      action: PayloadAction<string>
    ) {
      state.user = null;
      state.sessionId = null;
      state.accessToken = null;
      state.expiresAt = null;
      state.status = "unavailable";
      state.error = action.payload;
    },

    setAuthError(
      state,
      action: PayloadAction<string>
    ) {
      state.error = action.payload;
    },

    clearAuthError(state) {
      state.error = null;
    },
  },
});

export const {
  setSession,
  clearSession,
  setAuthUnavailable,
  setAuthError,
  clearAuthError,
} = authSlice.actions;

export default authSlice.reducer;