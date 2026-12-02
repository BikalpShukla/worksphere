import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import ProjectRealtimeStatus from "./ProjectRealtimeStatus";
import { useProjectRealtime } from "@/hooks/useProjectRealtime";
vi.mock("@/hooks/useProjectRealtime", () => ({
  useProjectRealtime: vi.fn(),
}));
const mockRealtime = vi.mocked(useProjectRealtime);
const organizationId = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";
describe("ProjectRealtimeStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it.each([
    ["idle", "Offline"],
    ["connecting", "Connecting"],
    ["connected", "Live updates"],
    ["disconnected", "Disconnected"],
    ["error", "Connection unavailable"],
  ] as const)("renders %s connection state", (status, label) => {
    mockRealtime.mockReturnValue(status);
    render(
      <ProjectRealtimeStatus
        organizationId={organizationId}
        projectId={projectId}
      />
    );
    expect(screen.getByRole("status").textContent).toContain(label);
  });
  it("subscribes using the correct organization and project", () => {
    mockRealtime.mockReturnValue("connected");
    render(
      <ProjectRealtimeStatus
        organizationId={organizationId}
        projectId={projectId}
      />
    );
    expect(mockRealtime).toHaveBeenCalledWith(
      organizationId,
      projectId
    );
  });
  it("announces connection status accessibly", () => {
    mockRealtime.mockReturnValue("connected");
    render(
      <ProjectRealtimeStatus
        organizationId={organizationId}
        projectId={projectId}
      />
    );
    expect(
      screen.getByRole("status").getAttribute("aria-live")
    ).toBe("polite");
  });
  it("updates the indicator when the connection changes", () => {
    mockRealtime.mockReturnValue("connecting");
    const { rerender } = render(
      <ProjectRealtimeStatus
        organizationId={organizationId}
        projectId={projectId}
      />
    );
    expect(screen.getByRole("status").textContent)
      .toContain("Connecting");
    mockRealtime.mockReturnValue("connected");
    rerender(
      <ProjectRealtimeStatus
        organizationId={organizationId}
        projectId={projectId}
      />
    );
    expect(screen.getByRole("status").textContent)
      .toContain("Live updates");
  });
});
