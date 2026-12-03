import { z } from "zod";
import type { AnalyticsReport } from "@/types/business.types";
const count = z.number().int().nonnegative();
const percentage = z.number().min(0).max(100);
const hours = z.number().nonnegative().nullable();
export const productivitySummarySchema = z.object({
  organization_id: z.uuid(),
  as_of_date: z.iso.date(),
  total_tasks: count,
  todo_tasks: count,
  in_progress_tasks: count,
  in_review_tasks: count,
  blocked_tasks: count,
  completed_tasks: count,
  cancelled_tasks: count,
  overdue_tasks: count,
  unassigned_tasks: count,
  completed_with_deadline: count,
  on_time_completed_tasks: count,
  total_activity_events: count,
  completion_rate: percentage,
  on_time_completion_rate: percentage.nullable(),
  average_completion_hours: hours,
});
export const projectHealthSchema = z.object({
  project_id: z.uuid(),
  risk_level: z.enum([
    "NO_DATA",
    "LOW",
    "MEDIUM",
    "HIGH",
  ]),
  overdue_rate: percentage,
  blocked_rate: percentage,
  summary: productivitySummarySchema,
});
export const memberWorkloadSchema = z.object({
  membership_id: z.uuid(),
  total_tasks: count,
  active_tasks: count,
  completed_tasks: count,
  overdue_tasks: count,
  blocked_tasks: count,
  activity_count: count,
});
export const workloadSchema = z.object({
  organization_id: z.uuid(),
  project_id: z.uuid(),
  total_members: count,
  unassigned_active_tasks: count,
  members: z.array(memberWorkloadSchema),
});
export const cycleTimeSchema = z.object({
  organization_id: z.uuid(),
  project_id: z.uuid(),
  completed_tasks: count,
  measured_tasks: count,
  average_hours: hours,
  minimum_hours: hours,
  maximum_hours: hours,
});
export const deliverySchema = z.object({
  organization_id: z.uuid(),
  project_id: z.uuid(),
  completed_tasks: count,
  completed_with_deadline: count,
  on_time_completed_tasks: count,
  late_completed_tasks: count,
  overdue_tasks: count,
  on_time_delivery_rate: percentage.nullable(),
});
export type ProjectHealth = z.infer<typeof projectHealthSchema>;
export type Workload = z.infer<typeof workloadSchema>;
export type CycleTime = z.infer<typeof cycleTimeSchema>;
export type Delivery = z.infer<typeof deliverySchema>;
export const analyticsSchemas = {
  "project-health": projectHealthSchema,
  workload: workloadSchema,
  "cycle-time": cycleTimeSchema,
  delivery: deliverySchema,
} as const;
export function parseAnalyticsResults<R extends AnalyticsReport>(
  report: R,
  results: unknown,
  organizationId: string,
  projectId: string
): z.infer<(typeof analyticsSchemas)[R]> {
  const parsed = analyticsSchemas[report].parse(results);
  const resultOrganizationId =
    "organization_id" in parsed
      ? parsed.organization_id
      : parsed.summary.organization_id;
  if (
    parsed.project_id.toLowerCase() !== projectId.toLowerCase() ||
    resultOrganizationId.toLowerCase() !== organizationId.toLowerCase()
  ) {
    throw new Error("Analytics results scope mismatch");
  }
  return parsed as z.infer<(typeof analyticsSchemas)[R]>;
}
