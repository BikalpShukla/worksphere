import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { usePathname } from "next/navigation";
import { NavigationLink } from "./NavigationLink";
vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
}));
describe("NavigationLink", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it("highlights the current route", () => {
    vi.mocked(usePathname).mockReturnValue("/organization/teams");
    render(
      <NavigationLink href="/organization/teams">
        Teams
      </NavigationLink>
    );
    expect(screen.getByRole("link", { name: "Teams" }))
      .toHaveAttribute("aria-current", "page");
  });
  it("highlights nested routes", () => {
    vi.mocked(usePathname).mockReturnValue("/organization/teams/details");
    render(
      <NavigationLink href="/organization/teams">
        Teams
      </NavigationLink>
    );
    expect(screen.getByRole("link"))
      .toHaveAttribute("aria-current", "page");
  });
  it("does not highlight unrelated routes", () => {
    vi.mocked(usePathname).mockReturnValue("/organization/settings");
    render(
      <NavigationLink href="/organization/teams">
        Teams
      </NavigationLink>
    );
    expect(screen.getByRole("link"))
      .not.toHaveAttribute("aria-current");
  });
  it("does not match partial route segments", () => {
    vi.mocked(usePathname).mockReturnValue("/organization/teams-other");
    render(
      <NavigationLink href="/organization/teams">
        Teams
      </NavigationLink>
    );
    expect(screen.getByRole("link"))
      .not.toHaveAttribute("aria-current");
  });
});
