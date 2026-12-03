import {
  render,
  screen,
  fireEvent,
} from "@testing-library/react";
import {
  describe,
  expect,
  it,
  vi,
  beforeEach,
} from "vitest";
import { AnalyticsPanel } from "./AnalyticsPanel";
const mocks = vi.hoisted(() => ({
  useProjectAnalytics: vi.fn(),
  useProjectMembers: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("@/hooks/useProjectAnalytics", () => ({
  useProjectAnalytics: mocks.useProjectAnalytics,
}));
vi.mock("@/hooks/useProjectMembers", () => ({
  useProjectMembers: mocks.useProjectMembers,
}));
const organizationId = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";
const membershipId = "33333333-3333-4333-8333-333333333333";
const scope = {
  organization_id: organizationId,
  project_id: projectId,
};
const health = {
  project_id: projectId,
  risk_level: "LOW",
  overdue_rate: 0,
  blocked_rate: 0,
  summary: {
    organization_id: organizationId,
    as_of_date: "2026-12-03",
    total_tasks: 2,
    todo_tasks: 1,
    in_progress_tasks: 0,
    in_review_tasks: 0,
    blocked_tasks: 0,
    completed_tasks: 1,
    cancelled_tasks: 0,
    overdue_tasks: 0,
    unassigned_tasks: 0,
    completed_with_deadline: 1,
    on_time_completed_tasks: 1,
    total_activity_events: 5,
    completion_rate: 50,
    on_time_completion_rate: 100,
    average_completion_hours: 12,
  },
};
const results: Record<string, unknown> = {
  "project-health": health,
  workload: {
    ...scope,
    total_members: 1,
    unassigned_active_tasks: 0,
    members: [
      {
        membership_id: membershipId,
        total_tasks: 2,
        active_tasks: 1,
        completed_tasks: 1,
        overdue_tasks: 0,
        blocked_tasks: 0,
        activity_count: 5,
      },
    ],
  },
  "cycle-time": {
    ...scope,
    completed_tasks: 1,
    measured_tasks: 1,
    average_hours: 12,
    minimum_hours: 12,
    maximum_hours: 12,
  },
  delivery: {
    ...scope,
    completed_tasks: 1,
    completed_with_deadline: 1,
    on_time_completed_tasks: 1,
    late_completed_tasks: 0,
    overdue_tasks: 0,
    on_time_delivery_rate: 100,
  },
};
describe("AnalyticsPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useProjectAnalytics.mockImplementation(
      (_org, _project, report: string) => ({
        isPending: false,
        isError: false,
        isFetching: false,
        refetch: mocks.refetch,
        data: {
          organizationId,
          projectId,
          report,
          generatedAt: "2026-12-03T06:00:00.000Z",
          results: results[report],
        },
      })
    );
    mocks.useProjectMembers.mockReturnValue({
      isSuccess: true,
      data: [
        {
          membershipId,
          membership: {
            user: { name: "Alex Developer" },
          },
        },
      ],
    });
  });
  function mount(workspace = "manager") {
    return render(
      <AnalyticsPanel
        organizationId={organizationId}
        projectId={projectId}
        workspace={workspace}
      />
    );
  }
  function open() {
    fireEvent.click(
      screen.getByRole("button", { name: "View analytics" })
    );
  }
  it.each(["organization", "manager", "auditor"])(
    "shows analytics for %s",
    workspace => {
      mount(workspace);
      expect(
        screen.getByRole("button", { name: "View analytics" })
      ).toBeInTheDocument();
    }
  );
  it.each(["member", "platform", "unknown"])(
    "does not request analytics for %s",
    workspace => {
      mount(workspace);
      expect(
        screen.queryByText("Analytics and reporting")
      ).not.toBeInTheDocument();
      expect(mocks.useProjectAnalytics).not.toHaveBeenCalled();
    }
  );
  it("does not request reports before expansion", () => {
    mount();
    expect(mocks.useProjectAnalytics).not.toHaveBeenCalled();
  });
  it("loads the scoped project health report", () => {
    mount();
    open();
    expect(mocks.useProjectAnalytics).toHaveBeenCalledWith(
      organizationId,
      projectId,
      "project-health"
    );
    expect(screen.getByText("Project risk")).toBeInTheDocument();
    expect(screen.getByText("LOW")).toBeInTheDocument();
  });
  it("loads workload and resolves member names", () => {
    mount();
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Team workload" })
    );
    expect(mocks.useProjectAnalytics).toHaveBeenLastCalledWith(
      organizationId,
      projectId,
      "workload"
    );
    expect(screen.getByText("Alex Developer")).toBeInTheDocument();
  });
  it("loads the cycle time report", () => {
    mount();
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Cycle time" })
    );
    expect(
      screen.getByText("Average cycle time")
    ).toBeInTheDocument();
  });
  it("loads the delivery performance report", () => {
    mount();
    open();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Delivery performance",
      })
    );
    expect(
      screen.getByText("On-time delivery rate")
    ).toBeInTheDocument();
  });
  it("refreshes the selected report", () => {
    mount();
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Refresh report" })
    );
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
  it("handles API failures", () => {
    mocks.useProjectAnalytics.mockReturnValue({
      isPending: false,
      isError: true,
      error: new Error("Analytics unavailable"),
      refetch: mocks.refetch,
    });
    mount();
    open();
    expect(
      screen.getByText("Analytics unavailable")
    ).toBeInTheDocument();
  });
  it("rejects invalid analytics results", () => {
    mocks.useProjectAnalytics.mockReturnValue({
      isPending: false,
      isError: false,
      refetch: mocks.refetch,
      data: {
        generatedAt: "2026-12-03T06:00:00.000Z",
        results: {},
      },
    });
    mount();
    open();
    expect(
      screen.getByText(
        "Invalid analytics response. Please refresh the report."
      )
    ).toBeInTheDocument();
  });
  it("hides analytics when collapsed", () => {
    mount();
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Hide analytics" })
    );
    expect(
      screen.queryByText("Project risk")
    ).not.toBeInTheDocument();
  });
});
