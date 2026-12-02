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
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  realtimeStart: vi.fn(),
  realtimeClose: vi.fn(),
  listening: false,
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

vi.mock("../src/config/database", () => ({
  connectDatabase: mocks.connectDatabase,
  disconnectDatabase: mocks.disconnectDatabase,
}));

vi.mock("../src/modules/realtime/services/realtime.service", () => ({
  createRealtimeServer: vi.fn(() => ({
    start: mocks.realtimeStart,
    close: mocks.realtimeClose,
  })),
}));
describe("WorkSphere Server Lifecycle Tests", () => {
  const signalHandlers = new Map<string, () => void>();

  let serverErrorHandler: (error: Error) => void;
  let closeHandler: (error?: Error) => void;

  async function flushAsync(): Promise<void> {
    await vi.advanceTimersByTimeAsync(0);
  }

  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.useFakeTimers();

    signalHandlers.clear();

    mocks.listening = false;

    mocks.connectDatabase.mockResolvedValue(undefined);
    mocks.disconnectDatabase.mockResolvedValue(undefined);
    mocks.realtimeStart.mockResolvedValue(undefined);
    mocks.realtimeClose.mockImplementation(
      () => new Promise<void>((resolve, reject) => {
        if (mocks.listen.mock.calls.length === 0) {
          resolve();
          return;
        }
        mocks.close((error?: NodeJS.ErrnoException) => {
          if (error && error.code !== "ERR_SERVER_NOT_RUNNING") {
            reject(error);
            return;
          }
          resolve();
        });
      })
    );

    mocks.createServer.mockReturnValue({
      listen: mocks.listen,
      close: mocks.close,
      on: mocks.on,

      get listening() {
        return mocks.listening;
      },
    });

    mocks.listen.mockImplementation(
      (_port: number, callback: () => void) => {
        mocks.listening = true;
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

    vi.spyOn(process, "exit").mockImplementation(
      () => undefined as never
    );

    vi.spyOn(console, "log").mockImplementation(
      () => {}
    );

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  // ==========================================
  // Server Startup Tests
  // ==========================================

  it("should create the HTTP server", async () => {
    await import("../src/server");
    await flushAsync();

    expect(mocks.createServer).toHaveBeenCalledWith(
      mocks.app
    );
  });

  it("should connect to the database during startup", async () => {
    await import("../src/server");
    await flushAsync();

    expect(
      mocks.connectDatabase
    ).toHaveBeenCalledTimes(1);
  });

  it("should connect to database before listening", async () => {
    let resolveConnection!: () => void;

    mocks.connectDatabase.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveConnection = resolve;
      })
    );

    await import("../src/server");

    expect(mocks.listen).not.toHaveBeenCalled();

    resolveConnection();
    await flushAsync();

    expect(mocks.listen).toHaveBeenCalledTimes(1);
  });

  it("should listen on the configured port", async () => {
    await import("../src/server");
    await flushAsync();

    expect(mocks.listen).toHaveBeenCalledWith(
      5000,
      expect.any(Function)
    );
  });

  it("should log server startup information", async () => {
    await import("../src/server");
    await flushAsync();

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

  it("should not start HTTP server when database connection fails", async () => {
    mocks.connectDatabase.mockRejectedValue(
      new Error("Database unavailable")
    );

    await import("../src/server");
    await flushAsync();

    expect(mocks.listen).not.toHaveBeenCalled();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(1);

    expect(console.error).toHaveBeenCalledWith(
      "Application startup failed."
    );
  });

  it("should handle HTTP server errors", async () => {
    await import("../src/server");
    await flushAsync();

    mocks.listening = false;

    serverErrorHandler(
      new Error("Port already in use")
    );
    await flushAsync();
    closeHandler();

    await flushAsync();

    expect(console.error).toHaveBeenCalledWith(
      "HTTP server error."
    );

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(1);
  });

  // ==========================================
  // Signal Handling Tests
  // ==========================================

  it("should register SIGINT and SIGTERM handlers", async () => {
    await import("../src/server");
    await flushAsync();

    expect(signalHandlers.has("SIGINT")).toBe(true);
    expect(signalHandlers.has("SIGTERM")).toBe(true);
  });

  it.each(["SIGINT", "SIGTERM"])(
    "should initiate graceful shutdown on %s",
    async (signal) => {
      await import("../src/server");
      await flushAsync();

      signalHandlers.get(signal)!();

      await flushAsync();
      expect(mocks.close).toHaveBeenCalledTimes(1);

      expect(console.log).toHaveBeenCalledWith(
        `${signal} received. Shutting down server...`
      );

      await flushAsync();
      closeHandler();
      await flushAsync();
    }
  );

  it("should prevent duplicate shutdown attempts", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();
    signalHandlers.get("SIGTERM")!();

    await flushAsync();
    expect(mocks.close).toHaveBeenCalledTimes(1);

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);
  });

  // ==========================================
  // Graceful Shutdown Tests
  // ==========================================

  it("should close HTTP server before disconnecting database", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    await flushAsync();
    expect(mocks.close).toHaveBeenCalledTimes(1);

    expect(
      mocks.disconnectDatabase
    ).not.toHaveBeenCalled();

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);
  });

  it("should exit successfully after graceful shutdown", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(console.log).toHaveBeenCalledWith(
      "HTTP server closed successfully."
    );

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("should handle HTTP server shutdown errors", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    await flushAsync();
    expect(mocks.close).toHaveBeenCalledTimes(1);

    closeHandler(
      new Error("Unable to close server")
    );

    await flushAsync();

    expect(console.error).toHaveBeenCalledWith(
      "Realtime server shutdown failed."
    );

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("should handle database disconnection errors", async () => {
    mocks.disconnectDatabase.mockRejectedValue(
      new Error("Database shutdown failed")
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(console.error).toHaveBeenCalledWith(
      "Database shutdown failed."
    );

    expect(process.exit).toHaveBeenCalledWith(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("should exit when graceful shutdown times out", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    await vi.advanceTimersByTimeAsync(9999);

    expect(process.exit).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    expect(console.error).toHaveBeenCalledWith(
      "Graceful shutdown timed out."
    );

    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it("should wait for database disconnection before exiting", async () => {
    let resolveDisconnection!: () => void;

    mocks.disconnectDatabase.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveDisconnection = resolve;
      })
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).not.toHaveBeenCalled();

    resolveDisconnection();
    await flushAsync();

    expect(process.exit).toHaveBeenCalledWith(0);
  });

  // ==========================================
  // Startup Interruption Tests
  // ==========================================

  it("should handle shutdown requested during database startup", async () => {
    let resolveConnection!: () => void;

    mocks.connectDatabase.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveConnection = resolve;
      })
    );

    await import("../src/server");

    signalHandlers.get("SIGINT")!();

    resolveConnection();
    await flushAsync();

    expect(mocks.listen).not.toHaveBeenCalled();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(0);
  });

  // ==========================================
  // NEW: Startup and Shutdown Reliability Tests
  // ==========================================

  it.each(["SIGINT", "SIGTERM"])(
    "should start shutdown deadline immediately on %s during database startup",
    async (signal) => {
      mocks.connectDatabase.mockReturnValue(
        new Promise<void>(() => {})
      );

      await import("../src/server");
      await flushAsync();

      signalHandlers.get(signal)!();

      expect(vi.getTimerCount()).toBe(1);

      expect(console.log).toHaveBeenCalledWith(
        `${signal} received. Shutting down server...`
      );

      expect(mocks.listen).not.toHaveBeenCalled();

      expect(
        mocks.disconnectDatabase
      ).not.toHaveBeenCalled();
    }
  );

  it("should force exit when database startup hangs during shutdown", async () => {
    mocks.connectDatabase.mockReturnValue(
      new Promise<void>(() => {})
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    await vi.advanceTimersByTimeAsync(9999);

    expect(process.exit).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    expect(process.exit).toHaveBeenCalledWith(1);

    expect(console.error).toHaveBeenCalledWith(
      "Graceful shutdown timed out."
    );

    expect(mocks.listen).not.toHaveBeenCalled();
  });

  it("should handle database startup rejection during shutdown", async () => {
    let rejectConnection!: (error: Error) => void;

    mocks.connectDatabase.mockReturnValue(
      new Promise<void>((_resolve, reject) => {
        rejectConnection = reject;
      })
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGTERM")!();

    rejectConnection(
      new Error("Database connection failed")
    );

    await flushAsync();

    expect(mocks.listen).not.toHaveBeenCalled();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(1);

    expect(vi.getTimerCount()).toBe(0);
  });

  it("should prevent duplicate shutdown timers during database startup", async () => {
    mocks.connectDatabase.mockReturnValue(
      new Promise<void>(() => {})
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();
    signalHandlers.get("SIGTERM")!();

    expect(vi.getTimerCount()).toBe(1);

    expect(mocks.listen).not.toHaveBeenCalled();
  });

  it("should close the HTTP server when shutdown occurs before listening completes", async () => {
    let listenCallback!: () => void;

    mocks.listen.mockImplementation(
      (_port: number, callback: () => void) => {
        listenCallback = callback;
        mocks.listening = false;
      }
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGTERM")!();

    await flushAsync();
    expect(mocks.close).toHaveBeenCalledTimes(1);

    listenCallback();

    expect(console.log).not.toHaveBeenCalledWith(
      "WorkSphere API running on port 5000"
    );

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it("should tolerate an HTTP server that is already stopped", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    const error = Object.assign(
      new Error("Server is not running"),
      {
        code: "ERR_SERVER_NOT_RUNNING",
      }
    );

    await flushAsync();
    closeHandler(error);
    await flushAsync();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it("should force exit when database disconnection hangs", async () => {
    mocks.disconnectDatabase.mockReturnValue(
      new Promise<void>(() => {})
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGTERM")!();

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(
      mocks.disconnectDatabase
    ).toHaveBeenCalledTimes(1);

    expect(process.exit).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(10000);

    expect(process.exit).toHaveBeenCalledWith(1);
  });

  // ==========================================
  // Shutdown Deadline Regression Tests
  // ==========================================

  it("should not continue startup cleanup after shutdown deadline expires", async () => {
    let resolveConnection!: () => void;

    mocks.connectDatabase.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveConnection = resolve;
      })
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();
    await vi.advanceTimersByTimeAsync(10000);

    expect(process.exit).toHaveBeenCalledWith(1);

    resolveConnection();
    await flushAsync();

    expect(mocks.listen).not.toHaveBeenCalled();
    expect(mocks.close).not.toHaveBeenCalled();
    expect(mocks.disconnectDatabase).not.toHaveBeenCalled();
    expect(process.exit).toHaveBeenCalledTimes(1);
  });

  it("should not disconnect database after HTTP shutdown deadline expires", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGTERM")!();

    await flushAsync();
    expect(mocks.close).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(10000);

    expect(process.exit).toHaveBeenCalledWith(1);

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(mocks.disconnectDatabase).not.toHaveBeenCalled();
    expect(process.exit).toHaveBeenCalledTimes(1);
  });

  it("should reject HTTP shutdown errors with unexpected error codes", async () => {
    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGINT")!();

    const error = Object.assign(
      new Error("Unexpected HTTP shutdown error"),
      { code: "ERR_UNEXPECTED_SHUTDOWN" }
    );

    await flushAsync();
    closeHandler(error);
    await flushAsync();

    expect(console.error).toHaveBeenCalledWith(
      "Realtime server shutdown failed."
    );

    expect(mocks.disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(process.exit).toHaveBeenCalledWith(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("should not exit twice when database disconnection finishes after timeout", async () => {
    let resolveDisconnection!: () => void;

    mocks.disconnectDatabase.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveDisconnection = resolve;
      })
    );

    await import("../src/server");
    await flushAsync();

    signalHandlers.get("SIGTERM")!();

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(mocks.disconnectDatabase).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(10000);

    expect(process.exit).toHaveBeenCalledWith(1);

    resolveDisconnection();
    await flushAsync();

    expect(process.exit).toHaveBeenCalledTimes(1);
    expect(process.exit).not.toHaveBeenCalledWith(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("should gracefully shut down when a running HTTP server emits an error", async () => {
    await import("../src/server");
    await flushAsync();

    expect(mocks.listening).toBe(true);

    serverErrorHandler(
      new Error("Unexpected HTTP server failure")
    );

    expect(console.error).toHaveBeenCalledWith(
      "HTTP server error."
    );

    await flushAsync();
    expect(mocks.close).toHaveBeenCalledTimes(1);
    expect(mocks.disconnectDatabase).not.toHaveBeenCalled();

    await flushAsync();
    closeHandler();
    await flushAsync();

    expect(mocks.disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(process.exit).toHaveBeenCalledWith(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
