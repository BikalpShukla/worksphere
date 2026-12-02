import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/milestone.service";
export async function listMilestonesController(
  req: Request, res: Response
) {
  const data = await service.listMilestones(
    requireTenantContext(req),
    req.params.projectId
  );
  res.status(200).json({ success: true, data });
}
export async function createMilestoneController(
  req: Request, res: Response
) {
  const data = await service.createMilestone(
    requireTenantContext(req),
    req.params.projectId,
    req.body
  );
  res.status(201).json({ success: true, data });
}
export async function getMilestoneController(
  req: Request, res: Response
) {
  const data = await service.getMilestone(
    requireTenantContext(req),
    req.params.projectId,
    req.params.milestoneId
  );
  res.status(200).json({ success: true, data });
}
export async function updateMilestoneController(
  req: Request, res: Response
) {
  const data = await service.updateMilestone(
    requireTenantContext(req),
    req.params.projectId,
    req.params.milestoneId,
    req.body
  );
  res.status(200).json({ success: true, data });
}
