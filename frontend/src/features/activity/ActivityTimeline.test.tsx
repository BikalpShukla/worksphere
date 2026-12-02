import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ActivityTimeline } from "./ActivityTimeline";
const event = {
  id: "event-1",
  eventType: "TASK_CREATED",
  entityType: "Task",
  entityId: "task-1",
  actorMembershipId: "12345678-1234-1234-1234-123456789012",
  createdAt: "2026-12-02T10:00:00.000Z",
};
describe("ActivityTimeline", () => {
  it("renders the empty state", () => {
    render(<ActivityTimeline items={[]} />);
    expect(screen.getByText("No activity yet")).toBeTruthy();
  });
  it("renders a custom title", () => {
    render(
      <ActivityTimeline title="Project activity" items={[]} />
    );
    expect(screen.getByText("Project activity")).toBeTruthy();
  });
  it("renders an activity event", () => {
    render(<ActivityTimeline items={[event]} />);
    expect(screen.getByText("TASK CREATED")).toBeTruthy();
    expect(screen.getByText(/Member 12345678/)).toBeTruthy();
  });
  it("renders system-generated events", () => {
    render(
      <ActivityTimeline
        items={[{ ...event, actorMembershipId: null }]}
      />
    );
    expect(screen.getByText(/System/)).toBeTruthy();
  });
  it("preserves the machine-readable timestamp", () => {
    const { container } = render(
      <ActivityTimeline items={[event]} />
    );
    expect(
      container.querySelector("time")?.getAttribute("datetime")
    ).toBe(event.createdAt);
  });
  it("renders multiple activity records", () => {
    render(
      <ActivityTimeline
        items={[
          event,
          {
            ...event,
            id: "event-2",
            eventType: "TASK_COMPLETED",
          },
        ]}
      />
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
