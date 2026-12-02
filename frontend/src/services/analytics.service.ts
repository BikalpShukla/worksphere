import type { AppStore } from "@/store";
import {
  businessRequest,
  projectPath,
} from "@/lib/business-api";
import {
  analyticsReportSchema,
  analyticsResponseSchema,
  type AnalyticsReport,
} from "@/types/business.types";
export async function getProjectAnalytics(
  store: AppStore,
  organizationId: string,
  projectId: string,
  report: AnalyticsReport,
  signal?: AbortSignal
) {
  const validatedReport =
    analyticsReportSchema.parse(report);
  const result = await businessRequest(
    store,
    `${projectPath(organizationId, projectId)}/analytics/${validatedReport}`,
    analyticsResponseSchema,
    { signal }
  );
  if (
    result.organizationId.toLowerCase() !==
      organizationId.toLowerCase() ||
    result.projectId.toLowerCase() !==
      projectId.toLowerCase() ||
    result.report !== validatedReport
  ) {
    throw new Error("Analytics response scope mismatch");
  }
  return result;
}
