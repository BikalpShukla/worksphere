import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TaskCard } from "./TaskCard";
import type { Task } from "@/types/business.types";
const task: Task = {
  id: "11111111-1111-4111-8111-111111111111",
  organizationId: "22222222-2222-4222-8222-222222222222",
  projectId: "33333333-3333-4333-8333-333333333333",
  title: "Implement authentication",
  description: "Configure secure authentication",
  status: "TODO",
  priority: "HIGH",
  version: 1,
  parentTaskId: null,
  milestoneId: null,
  assigneeMembershipId: null,
  startDate: null,
  dueDate: null,
};
function setup(
  canEdit: boolean,
  canMove: boolean,
  pending = false
) {
  const onEdit = vi.fn();
  const onMove = vi.fn();
  render(
    <TaskCard
      task={task}
      canEdit={canEdit}
      canMove={canMove}
      pending={pending}
      onEdit={onEdit}
      onMove={onMove}
    />
  );
  return { onEdit, onMove };
}
describe("TaskCard permissions", () => {
  it("renders task information", () => {
    setup(false, false);
    expect(
      screen.getByText(task.title)
    ).toBeTruthy();
    expect(screen.getByText("High")).toBeTruthy();
  });
  it("hides mutation controls for read-only users", () => {
    setup(false, false);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Edit task" })
    ).toBeNull();
  });
  it("allows status updates without full editing permission", () => {
    const { onMove } = setup(false, true);
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "IN_PROGRESS" },
    });
    expect(onMove).toHaveBeenCalledWith(
      task,
      "IN_PROGRESS"
    );
    expect(
      screen.queryByRole("button", { name: "Edit task" })
    ).toBeNull();
  });
  it("allows managers to edit tasks", () => {
    const { onEdit } = setup(true, true);
    fireEvent.click(
      screen.getByRole("button", { name: "Edit task" })
    );
    expect(onEdit).toHaveBeenCalledWith(task);
  });
  it("keeps edit and movement permissions independent", () => {
    setup(true, false);
    expect(
      (screen.getByRole("combobox") as HTMLSelectElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", {
        name: "Edit task",
      }) as HTMLButtonElement).disabled
    ).toBe(false);
  });
  it("disables mutation controls while saving", () => {
    setup(true, true, true);
    expect(
      (screen.getByRole("combobox") as HTMLSelectElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", {
        name: "Edit task",
      }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
});
