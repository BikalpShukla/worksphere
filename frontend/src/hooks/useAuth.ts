"use client";

import { useCallback } from "react";

import { useQueryClient } from "@tanstack/react-query";

import {
  useAppSelector,
  useAppStore,
} from "@/store/hooks";

import {
  signIn,
  signOut,
  restoreSession,
} from "@/features/auth/auth.manager";

import type {
  LoginCredentials,
} from "@/types/auth.types";

export function useAuth() {
  const store = useAppStore();

  const queryClient = useQueryClient();

  const auth = useAppSelector(
    (state) => state.auth
  );

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      await queryClient.cancelQueries();

      queryClient.clear();

      return signIn(store, credentials);
    },
    [store, queryClient]
  );

  const logout = useCallback(
    async () => {
      await signOut(store);

      await queryClient.cancelQueries();

      queryClient.clear();
    },
    [store, queryClient]
  );

  const logoutAll = useCallback(
    async () => {
      await signOut(store, true);

      await queryClient.cancelQueries();

      queryClient.clear();
    },
    [store, queryClient]
  );

  const retrySession = useCallback(
    () => restoreSession(store),
    [store]
  );

  return {
    user: auth.user,
    status: auth.status,
    error: auth.error,

    isAuthenticated:
      auth.status === "authenticated",

    isInitializing:
      auth.status === "initializing",

    login,
    logout,
    logoutAll,
    retrySession,
  };
}