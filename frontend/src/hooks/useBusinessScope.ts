"use client";
import {
  useAppStore,
  useAppSelector,
} from "@/store/hooks";
export function useBusinessScope() {
  const store = useAppStore();
  const auth = useAppSelector(state => state.auth);
  const userId = auth.user?.id ?? "";
  const sessionId = auth.sessionId ?? "";
  const enabled =
    auth.status === "authenticated" &&
    Boolean(userId && sessionId);
  function assertSession() {
    const current = store.getState().auth;
    if (
      !enabled ||
      current.status !== "authenticated" ||
      current.user?.id !== userId ||
      current.sessionId !== sessionId
    ) {
      throw new Error("Authentication session changed");
    }
  }
  return {
    store,
    userId,
    sessionId,
    enabled,
    assertSession,
  };
}
