import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/notification.service";
export async function listNotificationsController(
  req: Request,
  res: Response
) {
  const data = await service.listNotifications(
    requireTenantContext(req),
    req.query
  );
  res.status(200).json({
    success: true,
    data,
  });
}
export async function getUnreadCountController(
  req: Request,
  res: Response
) {
  const data = await service.getUnreadCount(
    requireTenantContext(req)
  );
  res.status(200).json({
    success: true,
    data,
  });
}
export async function markAsReadController(
  req: Request,
  res: Response
) {
  const data = await service.markAsRead(
    requireTenantContext(req),
    req.params.notificationId
  );
  res.status(200).json({
    success: true,
    data,
  });
}
export async function markAllAsReadController(
  req: Request,
  res: Response
) {
  const data = await service.markAllAsRead(
    requireTenantContext(req)
  );
  res.status(200).json({
    success: true,
    data,
  });
}
