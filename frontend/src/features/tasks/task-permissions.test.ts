import { describe, expect, it } from "vitest";
import {
  canManageTasks,
  canMoveTask,
} from "./task-permissions";
const assignedTask = {
  assigneeMembershipId: "member-1",
};
describe("Task permissions", () => {
  it.each(["organization", "manager"])(
    "allows %s to manage tasks",
    workspace => {
      expect(canManageTasks(workspace)).toBe(true);
    }
  );
  it.each(["member", "auditor", "platform", "unknown"])(
    "denies task management to %s",
    workspace => {
      expect(canManageTasks(workspace)).toBe(false);
    }
  );
  it.each(["organization", "manager"])(
    "allows %s to move tasks",
    workspace => {
      expect(canMoveTask(workspace, assignedTask)).toBe(true);
    }
  );
  it("allows a member to move their assigned task", () => {
    expect(
      canMoveTask("member", assignedTask, "member-1")
    ).toBe(true);
  });
  it("denies moving another member's task", () => {
    expect(
      canMoveTask("member", assignedTask, "member-2")
    ).toBe(false);
  });
  it("denies moving an unassigned task", () => {
    expect(
      canMoveTask(
        "member",
        { assigneeMembershipId: null },
        "member-1"
      )
    ).toBe(false);
  });
  it("denies movement without membership identity", () => {
    expect(
      canMoveTask("member", assignedTask)
    ).toBe(false);
  });
  it("denies movement to auditors", () => {
    expect(
      canMoveTask("auditor", assignedTask, "member-1")
    ).toBe(false);
  });
  it("denies movement to unknown roles", () => {
    expect(
      canMoveTask("unknown", assignedTask, "member-1")
    ).toBe(false);
  });
});
