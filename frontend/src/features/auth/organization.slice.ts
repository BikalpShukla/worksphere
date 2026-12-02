import {
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";

import {
  clearSession,
  setAuthUnavailable,
  setSession,
} from "./auth.slice";

interface OrganizationState {
  selectedOrganizationId: string | null;
  sessionId: string | null;
}

const initialState: OrganizationState = {
  selectedOrganizationId: null,
  sessionId: null,
};

const organizationSlice = createSlice({
  name: "organization",

  initialState,

  reducers: {
    selectOrganization(
      state,
      action: PayloadAction<string>
    ) {
      state.selectedOrganizationId = action.payload;
    },

    clearOrganization(state) {
      state.selectedOrganizationId = null;
    },
  },

  extraReducers: (builder) => {
    builder
      .addCase(clearSession, () => initialState)
      .addCase(setAuthUnavailable, () => initialState)
      .addCase(setSession, (state, action) => {
        const sessionId =
          action.payload.session.sessionId;

        if (state.sessionId !== sessionId) {
          state.selectedOrganizationId = null;
        }

        state.sessionId = sessionId;
      });
  },
});

export const {
  selectOrganization,
  clearOrganization,
} = organizationSlice.actions;

export default organizationSlice.reducer;