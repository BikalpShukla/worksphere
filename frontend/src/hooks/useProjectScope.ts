"use client";
import { useBusinessScope } from "./useBusinessScope";
import {
  projectQueryKeys,
} from "@/lib/realtime/project-query-keys";
export function useProjectScope(
  organizationId: string,
  projectId: string
) {
  const scope = useBusinessScope();
  const key = projectQueryKeys.scope(
    scope.userId,
    scope.sessionId,
    organizationId,
    projectId
  );
  const enabled =
    scope.enabled &&
    Boolean(organizationId && projectId);
  function assertSession() {
    scope.assertSession();
    if (!enabled) {
      throw new Error("Project scope is unavailable");
    }
  }
  return {
    ...scope,
    key,
    enabled,
    assertSession,
  };
}
