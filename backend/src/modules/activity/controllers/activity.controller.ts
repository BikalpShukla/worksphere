import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/activity.service";
export async function listProjectActivityController(
  req: Request,
  res: Response
) {
  const data = await service.listProjectActivity(
    requireTenantContext(req),
    req.params.projectId,
    req.query
  );
  res.status(200).json({
    success: true,
    data,
  });
}
export async function listTaskActivityController(
  req: Request,
  res: Response
) {
  const data = await service.listTaskActivity(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId,
    req.query
  );
  res.status(200).json({
    success: true,
    data,
  });
}
