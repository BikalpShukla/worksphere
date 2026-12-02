import type { AppStore } from "@/store";
import {
  businessRequest,
  organizationPath,
  queryString,
} from "@/lib/business-api";
import {
  auditEventSchema,
  auditFiltersSchema,
  paginatedSchema,
  type AuditFilters,
} from "@/types/business.types";
export async function getAuditLogs(
  store: AppStore,
  organizationId: string,
  filters: AuditFilters = {},
  signal?: AbortSignal
) {
  const validatedFilters =
    auditFiltersSchema.parse(filters);
  const result = await businessRequest(
    store,
    `${organizationPath(organizationId)}/audit-logs${queryString(validatedFilters)}`,
    paginatedSchema(auditEventSchema),
    { signal }
  );
  if (
    result.items.some(
      item =>
        item.organizationId?.toLowerCase() !==
        organizationId.toLowerCase()
    )
  ) {
    throw new Error("Audit response scope mismatch");
  }
  return result;
}
