import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/team.service";
export async function listTeamsController(
  req: Request, res: Response
) {
  const data = await service.listTeams(
    requireTenantContext(req)
  );
  res.status(200).json({ success: true, data });
}
export async function getTeamController(
  req: Request, res: Response
) {
  const data = await service.getTeam(
    requireTenantContext(req),
    req.params.teamId
  );
  res.status(200).json({ success: true, data });
}
export async function createTeamController(
  req: Request, res: Response
) {
  const data = await service.createTeam(
    requireTenantContext(req),
    req.body
  );
  res.status(201).json({ success: true, data });
}
export async function updateTeamController(
  req: Request, res: Response
) {
  const data = await service.updateTeam(
    requireTenantContext(req),
    req.params.teamId,
    req.body
  );
  res.status(200).json({ success: true, data });
}
export async function addTeamMemberController(
  req: Request, res: Response
) {
  const data = await service.addTeamMember(
    requireTenantContext(req),
    req.params.teamId,
    req.body
  );
  res.status(200).json({ success: true, data });
}
export async function removeTeamMemberController(
  req: Request, res: Response
) {
  await service.removeTeamMember(
    requireTenantContext(req),
    req.params.teamId,
    req.params.membershipId
  );
  res.status(204).send();
}
