import type { Request, Response } from "express";
import {
  requireAuthContext,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/organization.service";
export async function listOrganizationsController(
  req: Request,
  res: Response
) {
  const auth = requireAuthContext(req);
  const data = await service.listOrganizations(auth.userId);
  res.status(200).json({ success: true, data });
}
export async function createOrganizationController(
  req: Request,
  res: Response
) {
  const auth = requireAuthContext(req);
  const data = await service.createOrganization(
    auth.userId,
    req.body
  );
  res.status(201).json({ success: true, data });
}
export async function getOrganizationController(
  req: Request,
  res: Response
) {
  const data = await service.getOrganization(
    requireTenantContext(req)
  );
  res.status(200).json({ success: true, data });
}
export async function updateOrganizationController(
  req: Request,
  res: Response
) {
  const data = await service.updateOrganization(
    requireTenantContext(req),
    req.body
  );
  res.status(200).json({ success: true, data });
}
