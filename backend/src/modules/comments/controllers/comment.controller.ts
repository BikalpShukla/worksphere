import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/comment.service";
export async function listCommentsController(
  req: Request,
  res: Response
) {
  const data = await service.listComments(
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
export async function createCommentController(
  req: Request,
  res: Response
) {
  const result = await service.createComment(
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
