import { describe, expect, it, vi } from "vitest";
import {
  organizationPath,
  projectPath,
  taskPath,
  queryString,
} from "./business-api";
vi.mock("@/lib/authenticated-api-client", () => ({
  authenticatedRequest: vi.fn(),
}));
const organizationId =
  "11111111-1111-4111-8111-111111111111";
const projectId =
  "22222222-2222-4222-8222-222222222222";
const taskId =
  "33333333-3333-4333-8333-333333333333";
describe("Business API utilities", () => {
  it("constructs organization path", () => {
    expect(organizationPath(organizationId))
      .toBe(`/organizations/${organizationId}`);
  });
  it("constructs tenant-scoped project path", () => {
    expect(projectPath(organizationId, projectId))
      .toBe(
        `/organizations/${organizationId}/projects/${projectId}`
      );
  });
  it("constructs tenant-scoped task path", () => {
    expect(taskPath(
      organizationId,
      projectId,
      taskId
    )).toBe(
      `/organizations/${organizationId}/projects/${projectId}/tasks/${taskId}`
    );
  });
  it("rejects invalid organization ID", () => {
    expect(() => organizationPath("invalid"))
      .toThrow();
  });
  it("rejects invalid project ID", () => {
    expect(() => projectPath(
      organizationId,
      "invalid"
    )).toThrow();
  });
  it("rejects invalid task ID", () => {
    expect(() => taskPath(
      organizationId,
      projectId,
      "invalid"
    )).toThrow();
  });
  it("rejects path traversal attempts", () => {
    expect(() => organizationPath("../admin"))
      .toThrow();
  });
  it("returns empty query for empty filters", () => {
    expect(queryString({})).toBe("");
  });
  it("serializes pagination", () => {
    expect(queryString({
      page: 1,
      limit: 20,
    })).toBe("?page=1&limit=20");
  });
  it("omits undefined and empty values", () => {
    expect(queryString({
      page: 1,
      search: "",
      status: undefined,
    })).toBe("?page=1");
  });
  it("preserves boolean false", () => {
    expect(queryString({
      unreadOnly: false,
    })).toBe("?unreadOnly=false");
  });
  it("preserves numeric zero", () => {
    expect(queryString({
      offset: 0,
    })).toBe("?offset=0");
  });
  it("encodes special characters", () => {
    const result = queryString({
      search: "API & Backend",
    });
    const params = new URLSearchParams(result);
    expect(params.get("search"))
      .toBe("API & Backend");
    expect([...params.keys()])
      .toEqual(["search"]);
  });
});
