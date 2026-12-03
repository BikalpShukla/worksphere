import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { WorkflowForm } from "./WorkflowForm";
import type { Workflow } from "@/types/business.types";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  getKey: vi.fn(),
  reset: vi.fn(),
  onClose: vi.fn(),
}));
vi.mock("@/hooks/useWorkflows", () => ({
  useCreateWorkflow: () => ({
    isPending: false,
    mutateAsync: mocks.create,
  }),
  useUpdateWorkflow: () => ({
    isPending: false,
    mutateAsync: mocks.update,
  }),
}));
vi.mock("@/features/tasks/useOperationKey", () => ({
  useOperationKey: () => ({
    getKey: mocks.getKey,
    reset: mocks.reset,
  }),
}));
const organizationId = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";
const workflow: Workflow = {
  id: "33333333-3333-4333-8333-333333333333",
  organizationId,
  projectId,
  name: "Task automation",
  description: null,
  triggerType: "TASK_CREATED",
  conditions: {},
  actions: [
    {
      type: "SEND_NOTIFICATION",
      recipient: "ASSIGNEE",
      title: "New task",
      message: "Please review your task.",
    },
  ],
  isActive: true,
  version: 3,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};
describe("WorkflowForm", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.create.mockResolvedValue(workflow);
    mocks.update.mockResolvedValue(workflow);
    mocks.getKey.mockReturnValue("workflow-operation-key");
  });
  function mount(existing?: Workflow) {
    return render(
      <WorkflowForm
        organizationId={organizationId}
        projectId={projectId}
        workflow={existing}
        onClose={mocks.onClose}
      />
    );
  }
  function fillForm() {
    fireEvent.change(screen.getByLabelText("Workflow name"), {
      target: { value: "Task automation" },
    });
    fireEvent.change(screen.getByLabelText("Notification title"), {
      target: { value: "New task" },
    });
    fireEvent.change(screen.getByLabelText("Notification message"), {
      target: { value: "Please review your task." },
    });
  }
  it("renders the workflow creation form", () => {
    mount();
    expect(screen.getByLabelText("Workflow name")).toBeInTheDocument();
    expect(screen.getByLabelText("Trigger event")).toBeInTheDocument();
    expect(screen.getByLabelText("Enable workflow")).toBeChecked();
  });
  it("adds and removes notification actions", () => {
    mount();
    fireEvent.click(
      screen.getByRole("button", { name: "Add notification action" })
    );
    expect(screen.getAllByLabelText("Notification title")).toHaveLength(2);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Remove action" })[1]
    );
    expect(screen.getAllByLabelText("Notification title")).toHaveLength(1);
  });
  it("limits workflows to five actions", () => {
    mount();
    const add = screen.getByRole("button", {
      name: "Add notification action",
    });
    for (let i = 0; i < 4; i++) {
      fireEvent.click(add);
    }
    expect(screen.getAllByLabelText("Notification title")).toHaveLength(5);
    expect(add).toBeDisabled();
  });
  it("prevents removing the final action", () => {
    mount();
    expect(
      screen.getByRole("button", { name: "Remove action" })
    ).toBeDisabled();
  });
  it("creates a workflow with an idempotency key", async () => {
    mount();
    fillForm();
    fireEvent.click(
      screen.getByRole("button", { name: "Save workflow" })
    );
    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith({
        input: expect.objectContaining({
          name: "Task automation",
          triggerType: "TASK_CREATED",
          conditions: {},
          actions: workflow.actions,
          isActive: true,
        }),
        idempotencyKey: "workflow-operation-key",
      });
      expect(mocks.onClose).toHaveBeenCalledTimes(1);
    });
  });
  it("updates a workflow using its existing version", async () => {
    mount(workflow);
    fireEvent.click(screen.getByLabelText("Enable workflow"));
    fireEvent.click(
      screen.getByRole("button", { name: "Save workflow" })
    );
    await waitFor(() => {
      expect(mocks.update).toHaveBeenCalledWith({
        workflowId: workflow.id,
        input: expect.objectContaining({
          version: 3,
          isActive: false,
        }),
        idempotencyKey: "workflow-operation-key",
      });
    });
  });
  it("rejects whitespace-only workflow names", async () => {
    mount();
    fillForm();
    fireEvent.change(screen.getByLabelText("Workflow name"), {
      target: { value: "   " },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save workflow" })
    );
    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("preserves form values when saving fails", async () => {
    mocks.create.mockRejectedValue(new Error("Workflow save failed"));
    mount();
    fillForm();
    fireEvent.click(
      screen.getByRole("button", { name: "Save workflow" })
    );
    expect(
      await screen.findByText("Workflow save failed")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Workflow name")).toHaveValue(
      "Task automation"
    );
    expect(mocks.onClose).not.toHaveBeenCalled();
  });
  it("closes the form when cancelled", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
