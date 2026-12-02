import { z } from "zod";
export const analyticsEndpointSchema = z.enum([
  "project-health",
  "workload",
  "cycle-time",
  "delivery",
]);
export type AnalyticsEndpoint =
  z.infer<typeof analyticsEndpointSchema>;
