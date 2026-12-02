import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { render } from "@testing-library/react";

import { makeStore } from "@/store";

import { useAppStore } from "@/store/hooks";

import {
  restoreSession,
} from "./auth.manager";

import AuthBootstrap from "./AuthBootstrap";

vi.mock("@/store/hooks", () => ({
  useAppStore: vi.fn(),
}));

vi.mock("./auth.manager", () => ({
  restoreSession: vi.fn(),
}));

describe("AuthBootstrap", () => {
  const store = makeStore();

  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(useAppStore)
      .mockReturnValue(store);

    vi.mocked(restoreSession)
      .mockResolvedValue(undefined);
  });

  it("should restore session when mounted", () => {
    render(<AuthBootstrap />);

    expect(restoreSession)
      .toHaveBeenCalledTimes(1);

    expect(restoreSession)
      .toHaveBeenCalledWith(store);
  });

  it("should not render visible content", () => {
    const { container } = render(
      <AuthBootstrap />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("should not restore again for the same store", () => {
    const { rerender } = render(
      <AuthBootstrap />
    );

    rerender(<AuthBootstrap />);

    expect(restoreSession)
      .toHaveBeenCalledTimes(1);
  });

  it("should restore when the store changes", () => {
    const { rerender } = render(
      <AuthBootstrap />
    );

    const nextStore = makeStore();

    vi.mocked(useAppStore)
      .mockReturnValue(nextStore);

    rerender(<AuthBootstrap />);

    expect(restoreSession)
      .toHaveBeenCalledTimes(2);

    expect(restoreSession)
      .toHaveBeenNthCalledWith(2, nextStore);
  });
});