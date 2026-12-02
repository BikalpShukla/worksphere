import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/workflow.service";
export async function listController(
  req: Request,
  res: Response
) {
  const data = await service.listWorkflows(
    requireTenantContext(req),
    req.params.projectId,
    req.query
  );
  res.json({ success: true, data });
}
export async function findController(
  req: Request,
  res: Response
) {
  const data = await service.findWorkflow(
    requireTenantContext(req),
    req.params.projectId,
    req.params.workflowId
  );
  res.json({ success: true, data });
}
export async function createController(
  req: Request,
  res: Response
) {
  const result = await service.createWorkflow(
    requireTenantContext(req),
    req.params.projectId,
    req.body,
    req.get("Idempotency-Key")
  );
  res.setHeader(
    "Idempotency-Replayed",
    String(result.replayed)
  );
  res.status(result.status).json({
    success: true,
    data: result.data,
  });
}
export async function updateController(
  req: Request,
  res: Response
) {
  const result = await service.updateWorkflow(
    requireTenantContext(req),
    req.params.projectId,
    req.params.workflowId,
    req.body,
    req.get("Idempotency-Key")
  );
  res.setHeader(
    "Idempotency-Replayed",
    String(result.replayed)
  );
  res.status(result.status).json({
    success: true,
    data: result.data,
  });
}
