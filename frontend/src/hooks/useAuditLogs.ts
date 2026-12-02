"use client";
import { useQuery } from "@tanstack/react-query";
import { useBusinessScope } from "./useBusinessScope";
import {
  getAuditLogs,
} from "@/services/audit.service";
import type {
  AuditFilters,
} from "@/types/business.types";
export function useAuditLogs(
  organizationId: string,
  filters: AuditFilters = {}
) {
  const scope = useBusinessScope();
  return useQuery({
    queryKey: [
      "audit-logs",
      scope.userId,
      scope.sessionId,
      organizationId,
      filters,
    ],
    enabled:
      scope.enabled &&
      Boolean(organizationId),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => {
      scope.assertSession();
      return getAuditLogs(
        scope.store,
        organizationId,
        filters,
        signal
      );
    },
  });
}
