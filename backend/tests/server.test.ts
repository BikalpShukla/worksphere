import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

const mocks = vi.hoisted(() => ({
  createServer: vi.fn(),
  listen: vi.fn(),
  close: vi.fn(),
  on: vi.fn(),
  app: vi.fn(),
}));

vi.mock("node:http", () => ({
  createServer: mocks.createServer,
}));

vi.mock("../src/app", () => ({
  default: mocks.app,
}));

vi.mock("../src/config/env", () => ({
  env: {
    PORT: 5000,
    NODE_ENV: "test",
  },
}));

describe("WorkSphere Server Lifecycle Tests", () => {
  const signalHandlers = new Map<string, () => void>();

  let serverErrorHandler: (error: Error) => void;
  let closeHandler: (error?: Error) => void;

  const exitError = new Error("Mock process exit");

  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.useFakeTimers();

    signalHandlers.clear();

    mocks.createServer.mockReturnValue({
      listen: mocks.listen,
      close: mocks.close,
      on: mocks.on,
    });

    mocks.listen.mockImplementation(
      (_port: number, callback: () => void) => {
        callback();
      }
    );

    mocks.on.mockImplementation(
      (event: string, handler: (error: Error) => void) => {
        if (event === "error") {
          serverErrorHandler = handler;
        }
      }
    );

    mocks.close.mockImplementation(
      (callback: (error?: Error) => void) => {
        closeHandler = callback;
      }
    );

    vi.spyOn(process, "on").mockImplementation(
      (event, listener) => {
        if (event === "SIGINT" || event === "SIGTERM") {
          signalHandlers.set(
            event,
            listener as () => void
          );
        }

        return process;
      }
    );

    vi.spyOn(process, "exit").mockImplementation(() => {
      throw exitError;
    });

    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("should create the HTTP server", async () => {
    await import("../src/server");

    expect(mocks.createServer).toHaveBeenCalledWith(
      mocks.app
    );
  });

  it("should listen on the configured port", async () => {
    await import("../src/server");

    expect(mocks.listen).toHaveBeenCalledWith(
      5000,
      expect.any(Function)
    );
  });

  it("should log server startup information", async () => {
    await import("../src/server");

    expect(console.log).toHaveBeenCalledWith(
      "WorkSphere API running on port 5000"
    );

    expect(console.log).toHaveBeenCalledWith(
      "Environment: test"
    );

    expect(console.log).toHaveBeenCalledWith(
      "Server URL: http://localhost:5000"
    );
  });

  it("should handle HTTP server errors", async () => {
    await import("../src/server");

    expect(() => {
      serverErrorHandler(new Error("Port already in use"));
    }).toThrow(exitError);

    expect(console.error).toHaveBeenCalledWith(
      "HTTP server error:",
      "Port already in use"
    );

    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it("should register SIGINT and SIGTERM handlers", async () => {
    await import("../src/server");

    expect(signalHandlers.has("SIGINT")).toBe(true);
    expect(signalHandlers.has("SIGTERM")).toBe(true);
  });

  it.each(["SIGINT", "SIGTERM"])(
    "should initiate graceful shutdown on %s",
    async (signal) => {
      await import("../src/server");

      signalHandlers.get(signal)!();

      expect(mocks.close).toHaveBeenCalledTimes(1);

      expect(console.log).toHaveBeenCalledWith(
        `${signal} received. Shutting down server...`
      );
    }
  );

  it("should exit successfully after graceful shutdown", async () => {
    await import("../src/server");

    signalHandlers.get("SIGINT")!();

    expect(() => {
      closeHandler();
    }).toThrow(exitError);

    expect(console.log).toHaveBeenCalledWith(
      "HTTP server closed successfully."
    );

    expect(process.exit).toHaveBeenCalledWith(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("should prevent duplicate shutdown attempts", async () => {
    await import("../src/server");

    signalHandlers.get("SIGINT")!();
    signalHandlers.get("SIGTERM")!();

    expect(mocks.close).toHaveBeenCalledTimes(1);
  });

  it("should handle shutdown errors", async () => {
    await import("../src/server");

    signalHandlers.get("SIGINT")!();

    expect(() => {
      closeHandler(new Error("Unable to close server"));
    }).toThrow(exitError);

    expect(console.error).toHaveBeenCalledWith(
      "Shutdown error:",
      "Unable to close server"
    );

    expect(process.exit).toHaveBeenCalledWith(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("should exit when graceful shutdown times out", async () => {
    await import("../src/server");

    signalHandlers.get("SIGINT")!();

    vi.advanceTimersByTime(9999);

    expect(process.exit).not.toHaveBeenCalled();

    expect(() => {
      vi.advanceTimersByTime(1);
    }).toThrow(exitError);

    expect(console.error).toHaveBeenCalledWith(
      "Graceful shutdown timed out."
    );

    expect(process.exit).toHaveBeenCalledWith(1);
  });
});