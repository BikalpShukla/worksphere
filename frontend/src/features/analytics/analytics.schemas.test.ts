import { describe, expect, it } from "vitest";
import {
  parseAnalyticsResults,
  projectHealthSchema,
  workloadSchema,
  cycleTimeSchema,
  deliverySchema,
} from "./analytics.schemas";
const organizationId = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";
const otherId = "33333333-3333-4333-8333-333333333333";
const scope = {
  organization_id: organizationId,
  project_id: projectId,
};
const summary = {
  organization_id: organizationId,
  as_of_date: "2026-12-03",
  total_tasks: 10,
  todo_tasks: 2,
  in_progress_tasks: 2,
  in_review_tasks: 1,
  blocked_tasks: 1,
  completed_tasks: 4,
  cancelled_tasks: 0,
  overdue_tasks: 1,
  unassigned_tasks: 2,
  completed_with_deadline: 4,
  on_time_completed_tasks: 3,
  total_activity_events: 20,
  completion_rate: 40,
  on_time_completion_rate: 75,
  average_completion_hours: 24,
};
const health = {
  project_id: projectId,
  risk_level: "MEDIUM",
  overdue_rate: 16.67,
  blocked_rate: 16.67,
  summary,
};
const workload = {
  ...scope,
  total_members: 1,
  unassigned_active_tasks: 2,
  members: [
    {
      membership_id: otherId,
      total_tasks: 8,
      active_tasks: 4,
      completed_tasks: 4,
      overdue_tasks: 1,
      blocked_tasks: 1,
      activity_count: 20,
    },
  ],
};
const cycle = {
  ...scope,
  completed_tasks: 4,
  measured_tasks: 4,
  average_hours: 24,
  minimum_hours: 12,
  maximum_hours: 48,
};
const delivery = {
  ...scope,
  completed_tasks: 4,
  completed_with_deadline: 4,
  on_time_completed_tasks: 3,
  late_completed_tasks: 1,
  overdue_tasks: 1,
  on_time_delivery_rate: 75,
};
describe("Analytics response schemas", () => {
  it("accepts project health responses", () => {
    expect(projectHealthSchema.parse(health)).toEqual(health);
  });
  it("accepts workload responses", () => {
    expect(workloadSchema.parse(workload)).toEqual(workload);
  });
  it("accepts cycle time responses", () => {
    expect(cycleTimeSchema.parse(cycle)).toEqual(cycle);
  });
  it("accepts delivery responses", () => {
    expect(deliverySchema.parse(delivery)).toEqual(delivery);
  });
  it("rejects invalid risk levels", () => {
    expect(() =>
      projectHealthSchema.parse({
        ...health,
        risk_level: "CRITICAL",
      })
    ).toThrow();
  });
  it.each([-1, 101, Infinity])(
    "rejects invalid percentage %s",
    value => {
      expect(() =>
        projectHealthSchema.parse({
          ...health,
          overdue_rate: value,
        })
      ).toThrow();
    }
  );
  it.each([-1, 1.5])(
    "rejects invalid task count %s",
    value => {
      expect(() =>
        cycleTimeSchema.parse({
          ...cycle,
          completed_tasks: value,
        })
      ).toThrow();
    }
  );
  it("rejects negative durations", () => {
    expect(() =>
      cycleTimeSchema.parse({
        ...cycle,
        average_hours: -10,
      })
    ).toThrow();
  });
  it("preserves unavailable cycle time values", () => {
    const result = cycleTimeSchema.parse({
      ...scope,
      completed_tasks: 0,
      measured_tasks: 0,
      average_hours: null,
      minimum_hours: null,
      maximum_hours: null,
    });
    expect(result.average_hours).toBeNull();
    expect(result.minimum_hours).toBeNull();
    expect(result.maximum_hours).toBeNull();
  });
  it("preserves unavailable delivery rates", () => {
    expect(
      deliverySchema.parse({
        ...delivery,
        completed_with_deadline: 0,
        on_time_completed_tasks: 0,
        late_completed_tasks: 0,
        on_time_delivery_rate: null,
      }).on_time_delivery_rate
    ).toBeNull();
  });
  it("rejects missing required metrics", () => {
    expect(() =>
      deliverySchema.parse({
        ...delivery,
        overdue_tasks: undefined,
      })
    ).toThrow();
  });
  it("rejects invalid member identifiers", () => {
    expect(() =>
      workloadSchema.parse({
        ...workload,
        members: [
          {
            ...workload.members[0],
            membership_id: "invalid",
          },
        ],
      })
    ).toThrow();
  });
  it("accepts an empty workload", () => {
    expect(
      workloadSchema.parse({
        ...scope,
        total_members: 0,
        unassigned_active_tasks: 0,
        members: [],
      }).members
    ).toEqual([]);
  });
  it("validates matching nested project and tenant scope", () => {
    expect(
      parseAnalyticsResults(
        "project-health",
        health,
        organizationId,
        projectId
      )
    ).toEqual(health);
  });
  it("rejects cross-tenant project health results", () => {
    expect(() =>
      parseAnalyticsResults(
        "project-health",
        health,
        otherId,
        projectId
      )
    ).toThrow("Analytics results scope mismatch");
  });
  it("rejects cross-tenant workload results", () => {
    expect(() =>
      parseAnalyticsResults(
        "workload",
        workload,
        otherId,
        projectId
      )
    ).toThrow("Analytics results scope mismatch");
  });
  it("rejects cross-project cycle time results", () => {
    expect(() =>
      parseAnalyticsResults(
        "cycle-time",
        cycle,
        organizationId,
        otherId
      )
    ).toThrow("Analytics results scope mismatch");
  });
  it("rejects cross-project delivery results", () => {
    expect(() =>
      parseAnalyticsResults(
        "delivery",
        delivery,
        organizationId,
        otherId
      )
    ).toThrow("Analytics results scope mismatch");
  });
  it("rejects a response for the wrong report", () => {
    expect(() =>
      parseAnalyticsResults(
        "delivery",
        cycle,
        organizationId,
        projectId
      )
    ).toThrow();
  });
});
