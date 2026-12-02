import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { ProgressBar } from "@/components/business/ProgressBar";
import { EmptyState } from "@/components/feedback/EmptyState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
describe("Business UI components", () => {
  it("renders accessible page heading", () => {
    render(<PageHeader title="Projects" />);
    expect(screen.getByRole("heading", {
      name: "Projects",
      level: 1,
    })).toBeInTheDocument();
  });
  it("renders page actions", () => {
    render(
      <PageHeader
        title="Teams"
        actions={<button>Create team</button>}
      />
    );
    expect(screen.getByRole("button", {
      name: "Create team",
    })).toBeInTheDocument();
  });
  it("renders metric values", () => {
    render(<MetricCard label="Projects" value={12} />);
    expect(screen.getByText("12")).toBeInTheDocument();
  });
  it("preserves zero metric values", () => {
    render(<MetricCard label="Tasks" value={0} />);
    expect(screen.getByText("0")).toBeInTheDocument();
  });
  it("renders section content", () => {
    render(
      <SectionCard title="Overview">
        <p>Workspace information</p>
      </SectionCard>
    );
    expect(screen.getByText("Workspace information"))
      .toBeInTheDocument();
  });
  it("formats status labels", () => {
    render(<StatusBadge status="IN_PROGRESS" />);
    expect(screen.getByText("In Progress")).toBeInTheDocument();
  });
  it("handles unknown statuses", () => {
    render(<StatusBadge status="CUSTOM_STATUS" />);
    expect(screen.getByText("Custom Status")).toBeInTheDocument();
  });
  it.each([
    [50, 50],
    [-10, 0],
    [150, 100],
    [NaN, 0],
    [Infinity, 0],
  ])("normalizes progress %s to %s", (value, expected) => {
    render(<ProgressBar value={value} />);
    expect(screen.getByRole("progressbar"))
      .toHaveAttribute("aria-valuenow", String(expected));
  });
  it("renders empty state", () => {
    render(<EmptyState title="No projects yet" />);
    expect(screen.getByText("No projects yet"))
      .toBeInTheDocument();
  });
  it("renders empty state action", () => {
    render(
      <EmptyState
        title="No teams"
        action={<button>Create team</button>}
      />
    );
    expect(screen.getByRole("button", {
      name: "Create team",
    })).toBeInTheDocument();
  });
  it("exposes accessible loading state", () => {
    render(<LoadingState />);
    expect(screen.getByRole("status"))
      .toHaveAttribute("aria-busy", "true");
  });
  it("renders error messages", () => {
    render(<ErrorState message="Request failed" />);
    expect(screen.getByRole("alert"))
      .toHaveTextContent("Request failed");
  });
  it("supports retry actions", () => {
    const retry = vi.fn();
    render(<ErrorState onRetry={retry} />);
    fireEvent.click(screen.getByRole("button", {
      name: "Try again",
    }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
  it("hides retry when no handler is supplied", () => {
    render(<ErrorState />);
    expect(screen.queryByRole("button", {
      name: "Try again",
    })).not.toBeInTheDocument();
  });
});
