import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TaskDetails } from "./TaskDetails";
const mocks = vi.hoisted(() => ({
  task: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("@/hooks/useTasks", () => ({
  useTask: mocks.task,
}));
vi.mock("@/features/comments/CommentsPanel", () => ({
  CommentsPanel: () => <div>Comment panel content</div>,
}));
vi.mock("@/features/attachments/AttachmentsPanel", () => ({
  AttachmentsPanel: () => <div>Attachment panel content</div>,
}));
vi.mock("@/features/activity/ActivityPanels", () => ({
  TaskActivityPanel: () => <div>Activity panel content</div>,
}));
const props = {
  organizationId: "organization-1",
  projectId: "project-1",
  taskId: "task-1",
  workspace: "auditor",
  onClose: vi.fn(),
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.task.mockReturnValue({
    isSuccess: true,
    isPending: false,
    isError: false,
    refetch: mocks.refetch,
    data: {
      title: "Implement authentication",
      description: "Configure secure authentication",
      status: "TODO",
      priority: "HIGH",
      version: 2,
      startDate: null,
      dueDate: "2026-12-10",
    },
  });
});
describe("TaskDetails", () => {
  it("loads the correct task scope", () => {
    render(<TaskDetails {...props} />);
    expect(mocks.task).toHaveBeenCalledWith(
      props.organizationId,
      props.projectId,
      props.taskId
    );
  });
  it("renders task information", () => {
    render(<TaskDetails {...props} />);
    expect(screen.getByText("Implement authentication")).toBeTruthy();
    expect(screen.getByText("Configure secure authentication")).toBeTruthy();
    expect(screen.getByText("2026-12-10")).toBeTruthy();
  });
  it("selects comments by default", () => {
    render(<TaskDetails {...props} />);
    expect(
      screen.getByRole("button", { name: "Comments" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      screen.getByText("Comment panel content")
        .closest("[hidden]")
    ).toBeNull();
  });
  it.each([
    ["Attachments", "Attachment panel content"],
    ["Activity", "Activity panel content"],
  ])("switches to %s", (label, content) => {
    render(<TaskDetails {...props} />);
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(
      screen.getByRole("button", { name: label })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      screen.getByText(content).closest("[hidden]")
    ).toBeNull();
    expect(
      screen.getByText("Comment panel content").closest("[hidden]")
    ).not.toBeNull();
  });
  it("closes the details panel", () => {
    render(<TaskDetails {...props} />);
    fireEvent.click(screen.getByRole("button", {
      name: "Close details",
    }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
  it("renders a loading state", () => {
    mocks.task.mockReturnValue({
      isSuccess: false,
      isPending: true,
      isError: false,
    });
    render(<TaskDetails {...props} />);
    expect(screen.getByRole("status")).toBeTruthy();
  });
  it("renders a request error", () => {
    mocks.task.mockReturnValue({
      isSuccess: false,
      isPending: false,
      isError: true,
      error: new Error("Task request failed"),
      refetch: mocks.refetch,
    });
    render(<TaskDetails {...props} />);
    expect(screen.getByText("Task request failed")).toBeTruthy();
  });
});
