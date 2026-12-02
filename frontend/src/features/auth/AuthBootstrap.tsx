"use client";

import { useEffect } from "react";

import { useAppStore } from "@/store/hooks";

import { restoreSession } from "./auth.manager";

export default function AuthBootstrap() {
  const store = useAppStore();

  useEffect(() => {
    void restoreSession(store);
  }, [store]);

  return null;
}