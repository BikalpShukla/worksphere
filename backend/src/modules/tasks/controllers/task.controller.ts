import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/task.service";
export async function listTasksController(
  req: Request, res: Response
) {
  const data = await service.listTasks(
    requireTenantContext(req),
    req.params.projectId,
    req.query
  );
  res.status(200).json({
    success: true,
    data,
  });
}
export async function getTaskController(
  req: Request, res: Response
) {
  const data = await service.getTask(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId
  );
  res.status(200).json({
    success: true,
    data,
  });
}
export async function createTaskController(
  req: Request, res: Response
) {
  const result = await service.createTask(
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
export async function updateTaskController(
  req: Request, res: Response
) {
  const result = await service.updateTask(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId,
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
