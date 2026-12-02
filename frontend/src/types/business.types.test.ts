import { describe, expect, it } from "vitest";
import {
  paginationSchema,
  createOrganizationSchema,
  createProjectSchema,
  createTaskSchema,
  updateTaskSchema,
  createInvitationSchema,
  acceptInvitationSchema,
  analyticsReportSchema,
  analyticsResponseSchema,
  auditFiltersSchema,
  idempotencyKeySchema,
} from "./business.types";
const organizationId =
  "11111111-1111-4111-8111-111111111111";
const projectId =
  "22222222-2222-4222-8222-222222222222";
describe("Business schema validation", () => {
  it("accepts valid pagination", () => {
    expect(paginationSchema.safeParse({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    }).success).toBe(true);
  });
  it("rejects invalid pagination", () => {
    expect(paginationSchema.safeParse({
      page: 0,
      limit: 20,
      total: -1,
      totalPages: 0,
    }).success).toBe(false);
  });
  it("accepts a valid organization", () => {
    expect(createOrganizationSchema.safeParse({
      name: "WorkSphere",
      slug: "worksphere",
    }).success).toBe(true);
  });
  it("rejects invalid organization slug", () => {
    expect(createOrganizationSchema.safeParse({
      name: "WorkSphere",
      slug: "invalid slug!",
    }).success).toBe(false);
  });
  it("rejects unexpected organization fields", () => {
    expect(createOrganizationSchema.safeParse({
      name: "WorkSphere",
      slug: "worksphere",
      isActive: true,
    }).success).toBe(false);
  });
  it("accepts a valid project", () => {
    expect(createProjectSchema.safeParse({
      name: "Engineering Project",
      key: "ENG",
    }).success).toBe(true);
  });
  it("rejects an invalid project key", () => {
    expect(createProjectSchema.safeParse({
      name: "Engineering Project",
      key: "123!",
    }).success).toBe(false);
  });
  it("defaults task priority to MEDIUM", () => {
    expect(createTaskSchema.parse({
      title: "Implement API",
    }).priority).toBe("MEDIUM");
  });
  it("rejects empty task titles", () => {
    expect(createTaskSchema.safeParse({
      title: " ",
    }).success).toBe(false);
  });
  it("rejects invalid task priority", () => {
    expect(createTaskSchema.safeParse({
      title: "Implement API",
      priority: "INVALID",
    }).success).toBe(false);
  });
  it("rejects task update without version", () => {
    expect(updateTaskSchema.safeParse({
      title: "Updated task",
    }).success).toBe(false);
  });
  it("rejects task update without changes", () => {
    expect(updateTaskSchema.safeParse({
      version: 1,
    }).success).toBe(false);
  });
  it("rejects invalid task version", () => {
    expect(updateTaskSchema.safeParse({
      version: 0,
      title: "Updated task",
    }).success).toBe(false);
  });
  it("accepts valid task update", () => {
    expect(updateTaskSchema.safeParse({
      version: 1,
      status: "COMPLETED",
    }).success).toBe(true);
  });
  it("rejects malformed task assignee ID", () => {
    expect(createTaskSchema.safeParse({
      title: "Implement API",
      assigneeMembershipId: "invalid-id",
    }).success).toBe(false);
  });
  it("accepts valid invitation", () => {
    expect(createInvitationSchema.safeParse({
      email: "member@example.com",
      role: "TEAM_MEMBER",
    }).success).toBe(true);
  });
  it("rejects privileged invitation role", () => {
    expect(createInvitationSchema.safeParse({
      email: "member@example.com",
      role: "PLATFORM_ADMIN",
    }).success).toBe(false);
  });
  it("rejects malformed invitation email", () => {
    expect(createInvitationSchema.safeParse({
      email: "invalid-email",
      role: "TEAM_MEMBER",
    }).success).toBe(false);
  });
  it("accepts a valid invitation token", () => {
    expect(acceptInvitationSchema.safeParse({
      token: "a".repeat(64),
    }).success).toBe(true);
  });
  it("rejects malformed invitation token", () => {
    expect(acceptInvitationSchema.safeParse({
      token: "invalid-token",
    }).success).toBe(false);
  });
  it.each([
    "project-health",
    "workload",
    "cycle-time",
    "delivery",
  ])("accepts analytics report %s", report => {
    expect(
      analyticsReportSchema.safeParse(report).success
    ).toBe(true);
  });
  it("rejects unsupported analytics report", () => {
    expect(
      analyticsReportSchema.safeParse("invalid").success
    ).toBe(false);
  });
  it("accepts a valid analytics response", () => {
    expect(analyticsResponseSchema.safeParse({
      organizationId,
      projectId,
      report: "project-health",
      generatedAt: "2026-12-02T12:00:00.000Z",
      results: {
        totalTasks: 10,
        completedTasks: 5,
      },
    }).success).toBe(true);
  });
  it("rejects invalid analytics timestamp", () => {
    expect(analyticsResponseSchema.safeParse({
      organizationId,
      projectId,
      report: "project-health",
      generatedAt: "invalid-date",
      results: {},
    }).success).toBe(false);
  });
  it("rejects invalid audit outcome", () => {
    expect(auditFiltersSchema.safeParse({
      outcome: "INVALID",
    }).success).toBe(false);
  });
  it("rejects invalid audit actor ID", () => {
    expect(auditFiltersSchema.safeParse({
      actorUserId: "invalid",
    }).success).toBe(false);
  });
  it("accepts valid idempotency key", () => {
    expect(
      idempotencyKeySchema.safeParse(
        "task-create-12345678"
      ).success
    ).toBe(true);
  });
  it("rejects invalid idempotency key", () => {
    expect(
      idempotencyKeySchema.safeParse("a!").success
    ).toBe(false);
  });
});
