"use client";
import { useQuery } from "@tanstack/react-query";
import { useProjectScope } from "./useProjectScope";
import {
  projectQueryKeys,
} from "@/lib/realtime/project-query-keys";
import {
  getProjectAnalytics,
} from "@/services/analytics.service";
import type {
  AnalyticsReport,
} from "@/types/business.types";
export function useProjectAnalytics(
  organizationId: string,
  projectId: string,
  report: AnalyticsReport
) {
  const scope = useProjectScope(
    organizationId,
    projectId
  );
  return useQuery({
    queryKey: [
      ...projectQueryKeys.analytics(
        scope.userId,
        scope.sessionId,
        organizationId,
        projectId
      ),
      report,
    ],
    enabled: scope.enabled,
    retry: false,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getProjectAnalytics(
        scope.store,
        organizationId,
        projectId,
        report,
        signal
      );
    },
  });
}
