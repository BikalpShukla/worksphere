
import { createServer } from "node:http";
import app from "./app";
import { env } from "./config/env";

import {
  connectDatabase,
  disconnectDatabase,
} from "./config/database";

const server = createServer(app);

const SHUTDOWN_TIMEOUT_MS = 10000;

let isShuttingDown = false;
let isDatabaseStarting = true;
let hasListenStarted = false;
let shutdownTimedOut = false;

let databaseStartup: Promise<void>;

// ==========================================
// Application Startup
// ==========================================

async function startServer(): Promise<void> {
  try {
    await databaseStartup;

    isDatabaseStarting = false;

    // Prevent HTTP startup after shutdown is requested
    if (isShuttingDown) {
      return;
    }

    hasListenStarted = true;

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
    });
  } catch {
    isDatabaseStarting = false;

    console.error("Application startup failed.");

    await shutdown("Startup failure", 1);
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

  console.log(
    `${signal} received. Shutting down server...`
  );

  // Start the deadline immediately
  const timeout = setTimeout(() => {
    shutdownTimedOut = true;

    console.error("Graceful shutdown timed out.");

    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  let finalExitCode = exitCode;

  // Wait for pending database initialization
  if (isDatabaseStarting) {
    try {
      await databaseStartup;
    } catch {
      finalExitCode = 1;
    }
  }

  if (shutdownTimedOut) {
    return;
  }

  // Stop accepting HTTP requests
  try {
    if (hasListenStarted) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            if (
              "code" in error &&
              error.code === "ERR_SERVER_NOT_RUNNING"
            ) {
              resolve();
              return;
            }

            reject(error);
            return;
          }

          resolve();
        });
      });

      console.log(
        "HTTP server closed successfully."
      );
    }
  } catch {
    console.error("HTTP server shutdown failed.");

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

server.on("error", (error: Error) => {
  console.error(
    "HTTP server error:",
    error.message
  );

  // A failed listen operation has no active server
  if (!server.listening) {
    hasListenStarted = false;
  }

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

databaseStartup = Promise.resolve().then(
  connectDatabase
);

void startServer();
