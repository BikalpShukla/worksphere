"use client";

import { useState } from "react";

import { Provider } from "react-redux";

import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

import { makeStore } from "@/store";

import AuthBootstrap from "@/features/auth/AuthBootstrap";

export default function AppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const [store] = useState(makeStore);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },

          mutations: {
            retry: false,
          },
        },
      })
  );

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <AuthBootstrap />

        {children}
      </QueryClientProvider>
    </Provider>
  );
}