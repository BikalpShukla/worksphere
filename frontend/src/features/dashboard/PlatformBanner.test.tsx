import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PlatformBanner } from "./PlatformBanner";
describe("PlatformBanner", () => {
  it("renders the platform administrator heading", () => {
    render(<PlatformBanner />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Platform Administrator Dashboard",
      })
    ).toBeTruthy();
  });
  it("links to the existing workspace management route", () => {
    render(<PlatformBanner />);
    const link = screen.getByRole("link", {
      name: "Manage workspaces",
    });
    expect(link.getAttribute("href")).toBe("/workspaces");
  });
  it("describes the supported monitoring capabilities", () => {
    render(<PlatformBanner />);
    expect(
      screen.getByText(/monitor backend health, database readiness/i)
    ).toBeTruthy();
  });
});
