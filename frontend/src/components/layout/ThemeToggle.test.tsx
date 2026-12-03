import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { ThemeToggle } from "./ThemeToggle";
beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
describe("ThemeToggle", () => {
  it("defaults to light mode", () => {
    render(<ThemeToggle />);
    expect(
      screen.getByRole("button", {
        name: "Switch to dark mode",
      })
    ).toBeTruthy();
  });
  it("switches to dark mode and saves preference", () => {
    render(<ThemeToggle />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Switch to dark mode",
      })
    );
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("worksphere-theme")).toBe("dark");
  });
  it("restores the saved dark theme", () => {
    localStorage.setItem("worksphere-theme", "dark");
    render(<ThemeToggle />);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(
      screen.getByRole("button", {
        name: "Switch to light mode",
      })
    ).toBeTruthy();
  });
  it("switches back to light mode", () => {
    localStorage.setItem("worksphere-theme", "dark");
    render(<ThemeToggle />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Switch to light mode",
      })
    );
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("worksphere-theme")).toBe("light");
  });
});
