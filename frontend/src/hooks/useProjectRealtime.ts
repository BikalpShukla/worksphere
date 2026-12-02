"use client";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAppSelector,
  useAppStore,
} from "@/store/hooks";
import {
  createRealtimeSocket,
} from "@/lib/realtime/socket.client";
import {
  realtimeEventSchema,
} from "@/lib/realtime/realtime.types";
import {
  projectQueryKeys,
} from "@/lib/realtime/project-query-keys";
export type RealtimeStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "disconnected"
  | "error";
export function useProjectRealtime(
  organizationId: string | null,
  projectId: string | null
): RealtimeStatus {
  const queryClient = useQueryClient();
  const store = useAppStore();
  const accessToken = useAppSelector(
    (state) => state.auth.accessToken
  );
  const authStatus = useAppSelector(
    (state) => state.auth.status
  );
  const userId = useAppSelector(
    (state) => state.auth.user?.id
  );
  const sessionId = useAppSelector(
    (state) => state.auth.sessionId
  );
  const [status, setStatus] =
    useState<RealtimeStatus>("idle");
  useEffect(() => {
    if (
      authStatus !== "authenticated" ||
      !accessToken ||
      !userId ||
      !sessionId ||
      !organizationId ||
      !projectId
    ) {
      return;
    }
    let disposed = false;
    let subscribed = false;
    const socket = createRealtimeSocket(accessToken);
    const subscription = {
      organizationId,
      projectId,
    };
    const queryKey = projectQueryKeys.scope(
      userId,
      sessionId,
      organizationId,
      projectId
    );
    function isCurrentSession(): boolean {
      const auth = store.getState().auth;
      return (
        !disposed &&
        auth.status === "authenticated" &&
        auth.user?.id === userId &&
        auth.sessionId === sessionId &&
        auth.accessToken === accessToken
      );
    }
    function updateStatus(
      nextStatus: RealtimeStatus
    ): void {
      if (isCurrentSession()) {
        setStatus(nextStatus);
      }
    }
    function invalidateProject(): void {
      if (!isCurrentSession()) {
        return;
      }
      void queryClient.invalidateQueries({
        queryKey,
      });
    }
    socket.on("connect", () => {
      if (!isCurrentSession()) {
        socket.disconnect();
        return;
      }
      socket.timeout(5000).emit(
        "project:subscribe",
        subscription,
        (error, response) => {
          if (!isCurrentSession()) {
            return;
          }
          if (
            error ||
            !response ||
            !response.success
          ) {
            updateStatus("error");
            socket.disconnect();
            return;
          }
          subscribed = true;
          updateStatus("connected");
          invalidateProject();
        }
      );
    });
    socket.on("project:event", (input) => {
      if (!isCurrentSession() || !subscribed) {
        return;
      }
      const parsed =
        realtimeEventSchema.safeParse(input);
      if (!parsed.success) {
        return;
      }
      const event = parsed.data;
      if (
        event.organizationId !== organizationId ||
        event.projectId !== projectId
      ) {
        return;
      }
      invalidateProject();
    });
    socket.on("disconnect", () => {
      subscribed = false;
      updateStatus("disconnected");
    });
    socket.on("connect_error", () => {
      subscribed = false;
      updateStatus("error");
    });
    socket.io.on("reconnect_attempt", () => {
      updateStatus("connecting");
    });
    const unsubscribeStore = store.subscribe(() => {
      if (!isCurrentSession()) {
        socket.disconnect();
      }
    });
    const startupTimer = setTimeout(() => {
      if (isCurrentSession()) {
        updateStatus("connecting");
        socket.connect();
      }
    }, 0);
    return () => {
      disposed = true;
      clearTimeout(startupTimer);
      unsubscribeStore();
      socket.removeAllListeners();
      socket.io.removeAllListeners();
      socket.disconnect();
    };
  }, [
    accessToken,
    authStatus,
    userId,
    sessionId,
    organizationId,
    projectId,
    queryClient,
    store,
  ]);
  if (
    authStatus !== "authenticated" ||
    !accessToken ||
    !organizationId ||
    !projectId
  ) {
    return "idle";
  }
  return status;
}
