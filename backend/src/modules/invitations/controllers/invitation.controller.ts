import type { Request, Response } from "express";
import {
  requireAuthContext,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/invitation.service";
export async function listInvitationsController(
  req: Request,
  res: Response
) {
  const data = await service.listInvitations(
    requireTenantContext(req)
  );
  res.status(200).json({ success: true, data });
}
export async function createInvitationController(
  req: Request,
  res: Response
) {
  const data = await service.createInvitation(
    requireTenantContext(req),
    req.body
  );
  res.setHeader("Cache-Control", "no-store");
  res.status(201).json({ success: true, data });
}
export async function acceptInvitationController(
  req: Request,
  res: Response
) {
  const auth = requireAuthContext(req);
  const data = await service.acceptInvitation(
    auth.userId,
    req.body
  );
  res.status(200).json({ success: true, data });
}
export async function revokeInvitationController(
  req: Request,
  res: Response
) {
  await service.revokeInvitation(
    requireTenantContext(req),
    req.params.invitationId
  );
  res.status(204).send();
}
