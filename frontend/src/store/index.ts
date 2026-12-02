import { configureStore } from "@reduxjs/toolkit";

import authReducer from "@/features/auth/auth.slice";

import organizationReducer from "@/features/auth/organization.slice";

export function makeStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      organization: organizationReducer,
    },

    devTools: false,
  });
}

export type AppStore =
  ReturnType<typeof makeStore>;

export type RootState =
  ReturnType<AppStore["getState"]>;

export type AppDispatch =
  AppStore["dispatch"];