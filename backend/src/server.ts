import { createServer } from "node:http";

import app from "./app";
import { env } from "./config/env";

import {
  connectDatabase,
  disconnectDatabase,
} from "./config/database";

import {
  createRealtimeServer,
} from "./modules/realtime/services/realtime.service";

// ==========================================
// HTTP and Realtime Server
// ==========================================

const server = createServer(app);

const realtime = createRealtimeServer(server);

const SHUTDOWN_TIMEOUT_MS = 10000;
const STARTUP_TIMEOUT_MS = 20000;

let isShuttingDown = false;
let shutdownTimedOut = false;

let startup: Promise<void>;
let startupTimeout: ReturnType<typeof setTimeout> | undefined;

// ==========================================
// Application Initialization
// ==========================================

async function initialize(): Promise<void> {
  await connectDatabase();

  if (isShuttingDown) {
    return;
  }

  await realtime.start();
}

// ==========================================
// Application Startup
// ==========================================

async function startServer(): Promise<void> {
  startupTimeout = setTimeout(() => {
    console.error("Application startup timed out.");

    void shutdown("Startup timeout", 1);
  }, STARTUP_TIMEOUT_MS);

  try {
    await startup;

    if (isShuttingDown) {
      return;
    }

    server.listen(env.PORT, () => {
      if (isShuttingDown) {
        return;
      }

      console.log(
        `WorkSphere API running on port ${env.PORT}`
      );

      console.log(
        `Environment: ${env.NODE_ENV}`
      );

      console.log(
        `Server URL: http://localhost:${env.PORT}`
      );

      console.log("Socket.IO server ready.");
    });
  } catch {
    console.error("Application startup failed.");

    await shutdown("Startup failure", 1);
  } finally {
    clearTimeout(startupTimeout);
  }
}

// ==========================================
// Graceful Shutdown
// ==========================================

async function shutdown(
  signal: string,
  exitCode = 0
): Promise<void> {
  // Prevent duplicate shutdown attempts
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  clearTimeout(startupTimeout);

  console.log(
    `${signal} received. Shutting down server...`
  );

  // Enforce shutdown deadline
  const timeout = setTimeout(() => {
    shutdownTimedOut = true;

    console.error("Graceful shutdown timed out.");

    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  let finalExitCode = exitCode;

  // Wait for application initialization
  try {
    await startup;
  } catch {
    finalExitCode = 1;
  }

  if (shutdownTimedOut) {
    return;
  }

  // Close Socket.IO, Redis subscriber and HTTP server
  try {
    await realtime.close();

    console.log(
      "HTTP server closed successfully."
    );
  } catch {
    console.error("Realtime server shutdown failed.");

    finalExitCode = 1;
  }

  if (shutdownTimedOut) {
    return;
  }

  // Release database resources
  try {
    await disconnectDatabase();
  } catch {
    console.error("Database shutdown failed.");

    finalExitCode = 1;
  } finally {
    clearTimeout(timeout);
  }

  if (!shutdownTimedOut) {
    process.exit(finalExitCode);
  }
}

// ==========================================
// HTTP Server Error Handling
// ==========================================

server.on("error", () => {
  console.error("HTTP server error.");

  void shutdown("HTTP server failure", 1);
});

// ==========================================
// Operating System Signal Handling
// ==========================================

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

// ==========================================
// Initialize Application
// ==========================================

startup = Promise.resolve().then(initialize);

void startServer();
