import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import {
  getProjectAnalytics,
} from "../services/analytics.service";
export async function analyticsController(
  req: Request,
  res: Response
) {
  const data = await getProjectAnalytics(
    requireTenantContext(req),
    req.params.projectId,
    req.params.report
  );
  res.setHeader("Cache-Control", "no-store");
  res.json({
    success: true,
    data,
  });
}
