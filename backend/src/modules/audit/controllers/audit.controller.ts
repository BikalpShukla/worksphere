import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import {
  getAuditLogs,
} from "../services/audit.service";
export async function listController(
  req: Request,
  res: Response
) {
  const data = await getAuditLogs(
    requireTenantContext(req),
    req.query
  );
  res.setHeader("Cache-Control", "no-store");
  res.json({
    success: true,
    data,
  });
}
