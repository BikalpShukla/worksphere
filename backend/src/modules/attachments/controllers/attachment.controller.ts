import type {
  Request,
  Response,
} from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from
  "../services/attachment.service";
export async function listAttachmentsController(
  req: Request,
  res: Response
) {
  const data = await service.listAttachments(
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
export async function getAttachmentController(
  req: Request,
  res: Response
) {
  const data = await service.getAttachment(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId,
    req.params.attachmentId
  );
  res.status(200).json({
    success: true,
    data,
  });
}
export async function uploadAttachmentController(
  req: Request,
  res: Response
) {
  const data = await service.uploadAttachment(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId,
    req.file
  );
  res.status(201).json({
    success: true,
    data,
  });
}
export async function downloadAttachmentController(
  req: Request,
  res: Response
) {
  const data = await service.downloadAttachment(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId,
    req.params.attachmentId
  );
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    success: true,
    data,
  });
}
export async function deleteAttachmentController(
  req: Request,
  res: Response
) {
  await service.removeAttachment(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId,
    req.params.attachmentId
  );
  res.status(204).end();
}
