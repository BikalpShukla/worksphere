import { createServer } from "node:http";
import app from "./app";
import { env } from "./config/env";

const server = createServer(app);

server.on("error", (error: Error) => {
  console.error("HTTP server error:", error.message);
  process.exit(1);
});

server.listen(env.PORT, () => {
  console.log(`WorkSphere API running on port ${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log(`Server URL: http://localhost:${env.PORT}`);
});

let isShuttingDown = false;

function shutdown(signal: string): void {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(`${signal} received. Shutting down server...`);

  const timeout = setTimeout(() => {
    console.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10000);

  timeout.unref();

  server.close((error) => {
    clearTimeout(timeout);

    if (error) {
      console.error("Shutdown error:", error.message);
      process.exit(1);
    }

    console.log("HTTP server closed successfully.");
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));