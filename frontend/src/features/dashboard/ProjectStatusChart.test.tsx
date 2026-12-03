import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProjectStatusChart } from "./ProjectStatusChart";
describe("ProjectStatusChart", () => {
  it("renders project status labels", () => {
    render(
      <ProjectStatusChart
        total={24}
        inProgress={12}
        completed={8}
        onHold={2}
      />
    );
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("On hold")).toBeInTheDocument();
    expect(screen.getByText("Other statuses")).toBeInTheDocument();
    expect(screen.getByText("Total projects: 24")).toBeInTheDocument();
  });
  it("handles zero projects", () => {
    render(
      <ProjectStatusChart
        total={0}
        inProgress={0}
        completed={0}
        onHold={0}
      />
    );
    expect(screen.getByText("Total projects: 0")).toBeInTheDocument();
  });
  it("does not invent missing statistics", () => {
    render(<ProjectStatusChart total={10} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Project distribution is temporarily unavailable."
    );
  });
  it("handles inconsistent counts", () => {
    render(
      <ProjectStatusChart
        total={5}
        inProgress={4}
        completed={3}
        onHold={1}
      />
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Project distribution is temporarily unavailable."
    );
  });
});
