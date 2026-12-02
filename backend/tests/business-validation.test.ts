import { describe, it, expect } from "vitest";
import {
  createTaskSchema,
  updateTaskSchema,
  taskListSchema,
  idempotencyKeySchema,
} from "../src/modules/tasks/validations/task.schema";
import {
  createProjectSchema,
  updateProjectSchema,
  projectListSchema,
} from "../src/modules/projects/validations/project.schema";
import {
  createCommentSchema,
  commentListSchema,
} from "../src/modules/comments/validations/comment.schema";
describe("Task validation", () => {
  it("accepts a valid task", () => {
    expect(createTaskSchema.parse({
      title: "Implement dashboard",
    }).priority).toBe("MEDIUM");
  });
  it.each([
    {},
    { title: "" },
    { title: "A" },
    { title: "A".repeat(201) },
    { title: "Valid task", priority: "INVALID" },
    { title: "Valid task", organizationId: "injected" },
    { title: "Valid task", assigneeMembershipId: "invalid" },
    { title: "Valid task", dueDate: "invalid" },
  ])("rejects invalid task input %#", input => {
    expect(createTaskSchema.safeParse(input).success)
      .toBe(false);
  });
  it("accepts a versioned update", () => {
    expect(updateTaskSchema.safeParse({
      version: 1,
      status: "IN_PROGRESS",
    }).success).toBe(true);
  });
  it.each([
    { status: "IN_PROGRESS" },
    { version: 0, status: "IN_PROGRESS" },
    { version: -1, status: "IN_PROGRESS" },
    { version: 1.5, status: "IN_PROGRESS" },
    { version: 1 },
    { version: 1, status: "INVALID" },
    { version: 1, organizationId: "injected" },
  ])("rejects invalid task update %#", input => {
    expect(updateTaskSchema.safeParse(input).success)
      .toBe(false);
  });
  it.each([
    { page: 0 },
    { limit: 101 },
    { status: "INVALID" },
    { priority: "INVALID" },
  ])("rejects invalid task filters %#", input => {
    expect(taskListSchema.safeParse(input).success)
      .toBe(false);
  });
  it("applies pagination defaults", () => {
    expect(taskListSchema.parse({})).toMatchObject({
      page: 1,
      limit: 20,
    });
  });
  it.each([
    undefined,
    "",
    "short",
    "invalid key",
    "A".repeat(256),
  ])("rejects invalid idempotency key %#", key => {
    expect(idempotencyKeySchema.safeParse(key).success)
      .toBe(false);
  });
  it("accepts a valid idempotency key", () => {
    expect(idempotencyKeySchema.safeParse(
      "task-create-123"
    ).success).toBe(true);
  });
});
describe("Project validation", () => {
  it("normalizes project keys", () => {
    expect(createProjectSchema.parse({
      name: "WorkSphere",
      key: "ws",
    }).key).toBe("WS");
  });
  it.each([
    {},
    { name: "", key: "WS" },
    { name: "Project", key: "1WS" },
    { name: "Project", key: "WS SPACE" },
    { name: "Project", key: "WS", teamId: "invalid" },
    { name: "Project", key: "WS", organizationId: "injected" },
  ])("rejects invalid project input %#", input => {
    expect(createProjectSchema.safeParse(input).success)
      .toBe(false);
  });
  it("rejects an empty update", () => {
    expect(updateProjectSchema.safeParse({}).success)
      .toBe(false);
  });
  it("accepts a valid status update", () => {
    expect(updateProjectSchema.safeParse({
      status: "IN_PROGRESS",
    }).success).toBe(true);
  });
  it("rejects invalid project status", () => {
    expect(updateProjectSchema.safeParse({
      status: "INVALID",
    }).success).toBe(false);
  });
  it("rejects excessive pagination limits", () => {
    expect(projectListSchema.safeParse({
      limit: 101,
    }).success).toBe(false);
  });
});
describe("Comment validation", () => {
  it("trims valid comment content", () => {
    expect(createCommentSchema.parse({
      content: "  Task completed  ",
    }).content).toBe("Task completed");
  });
  it.each([
    {},
    { content: "" },
    { content: "   " },
    { content: "A".repeat(10001) },
    { content: "Valid", organizationId: "injected" },
  ])("rejects invalid comment input %#", input => {
    expect(createCommentSchema.safeParse(input).success)
      .toBe(false);
  });
  it("rejects invalid pagination", () => {
    expect(commentListSchema.safeParse({
      limit: 101,
    }).success).toBe(false);
  });
});
