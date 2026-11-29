import type { Request, Response } from "express";
import { env } from "../../config/env";
import { checkDatabaseHealth } from "../../config/database";

export function getHealth(
  _req: Request,
  res: Response
): void {
  res.status(200).json({
    success: true,
    status: "healthy",
    service: "worksphere-backend",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  });
}

export async function getReadiness(
  _req: Request,
  res: Response
): Promise<void> {
  const databaseHealthy = await checkDatabaseHealth();

  res.setHeader("Cache-Control", "no-store");

  res.status(databaseHealthy ? 200 : 503).json({
    success: databaseHealthy,
    status: databaseHealthy ? "ready" : "not_ready",
    service: "worksphere-backend",
    checks: {
      database: databaseHealthy
        ? "healthy"
        : "unavailable",
    },
    timestamp: new Date().toISOString(),
  });
}
