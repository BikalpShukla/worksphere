import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { CommentsPanel } from "./CommentsPanel";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  refetch: vi.fn(),
  comments: vi.fn(),
}));
vi.mock("@/hooks/useComments", () => ({
  useComments: mocks.comments,
  useCreateComment: () => ({
    mutateAsync: mocks.create,
    isPending: false,
  }),
}));
vi.mock("@/hooks/useProjectMembers", () => ({
  useProjectMembers: () => ({ data: [] }),
}));
vi.mock("@/features/tasks/useOperationKey", () => ({
  useOperationKey: () => ({
    getKey: () => "comment-operation-key",
    reset: vi.fn(),
  }),
}));
const props = {
  organizationId: "organization-1",
  projectId: "project-1",
  taskId: "task-1",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.create.mockResolvedValue({});
  mocks.comments.mockReturnValue({
    isPending: false,
    isError: false,
    refetch: mocks.refetch,
    data: {
      items: [],
      pagination: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      },
    },
  });
});
describe("CommentsPanel", () => {
  it("renders the empty state", () => {
    render(<CommentsPanel {...props} workspace="member" />);
    expect(screen.getByText("No comments yet")).toBeTruthy();
  });
  it.each(["organization", "manager", "member"])(
    "allows comments for %s",
    workspace => {
      render(<CommentsPanel {...props} workspace={workspace} />);
      expect(screen.getByLabelText("Add a comment")).toBeTruthy();
    }
  );
  it.each(["auditor", "platform", "unknown"])(
    "hides comment creation for %s",
    workspace => {
      render(<CommentsPanel {...props} workspace={workspace} />);
      expect(screen.queryByLabelText("Add a comment")).toBeNull();
    }
  );
  it("disables submission for blank content", () => {
    render(<CommentsPanel {...props} workspace="member" />);
    const button = screen.getByRole("button", {
      name: "Post comment",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
  it("submits a comment with an idempotency key", async () => {
    render(<CommentsPanel {...props} workspace="member" />);
    fireEvent.change(screen.getByLabelText("Add a comment"), {
      target: { value: "Task implementation completed." },
    });
    fireEvent.click(screen.getByRole("button", {
      name: "Post comment",
    }));
    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith({
        input: {
          content: "Task implementation completed.",
        },
        idempotencyKey: "comment-operation-key",
      });
    });
    await waitFor(() => {
      expect(
        (screen.getByLabelText("Add a comment") as HTMLTextAreaElement).value
      ).toBe("");
    });
  });
  it("preserves the draft when submission fails", async () => {
    mocks.create.mockRejectedValueOnce(
      new Error("Comment submission failed")
    );
    render(<CommentsPanel {...props} workspace="member" />);
    fireEvent.change(screen.getByLabelText("Add a comment"), {
      target: { value: "Important update" },
    });
    fireEvent.click(screen.getByRole("button", {
      name: "Post comment",
    }));
    expect(
      await screen.findByText("Comment submission failed")
    ).toBeTruthy();
    expect(
      (screen.getByLabelText("Add a comment") as HTMLTextAreaElement).value
    ).toBe("Important update");
  });
  it("renders existing comments", () => {
    mocks.comments.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        items: [{
          id: "comment-1",
          authorMembershipId: "12345678-1234-1234-1234-123456789012",
          content: "Existing discussion",
          createdAt: "2026-12-02T10:00:00.000Z",
        }],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      },
    });
    render(<CommentsPanel {...props} workspace="auditor" />);
    expect(screen.getByText("Existing discussion")).toBeTruthy();
    expect(screen.getByText("Member 12345678")).toBeTruthy();
  });
});
