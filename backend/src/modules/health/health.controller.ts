import type { Request, Response } from "express";
import { env } from "../../config/env";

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