import { AppError } from "../../../errors/AppError";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import {
  authorizeProject,
} from "../../authorization/services/resource.service";
import {
  validateId,
  parseInput,
} from "../../../shared/business/business.util";
import {
  requestAnalytics,
} from "../../jobs/clients/analytics.client";
import {
  analyticsEndpointSchema,
} from "../validations/analytics.schema";
import {
  getAnalyticsSnapshot,
} from "../repositories/analytics.repository";
export async function getProjectAnalytics(
  tenant: TenantContext,
  projectId: unknown,
  endpoint: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.ANALYTICS_READ
  );
  const pid = validateId(projectId);
  const report = parseInput(
    analyticsEndpointSchema,
    endpoint
  );
  await authorizeProject(tenant, pid, "read");
  const payload = await getAnalyticsSnapshot(
    tenant.organizationId,
    pid
  );
  try {
    const results = await requestAnalytics(
      report,
      payload
    );
    return {
      organizationId: tenant.organizationId,
      projectId: pid,
      report,
      generatedAt: new Date().toISOString(),
      results,
    };
  } catch {
    throw new AppError(
      "Analytics service temporarily unavailable",
      503,
      "ANALYTICS_SERVICE_UNAVAILABLE"
    );
  }
}
