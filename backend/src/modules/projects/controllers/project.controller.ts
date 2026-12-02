import type { Request, Response } from "express";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import * as service from "../services/project.service";
export async function listProjectsController(
  req: Request, res: Response
) {
  const data = await service.listProjects(
    requireTenantContext(req), req.query
  );
  res.status(200).json({ success: true, data });
}
export async function createProjectController(
  req: Request, res: Response
) {
  const data = await service.createProject(
    requireTenantContext(req), req.body
  );
  res.status(201).json({ success: true, data });
}
export async function getProjectController(
  req: Request, res: Response
) {
  const data = await service.getProject(
    requireTenantContext(req), req.params.projectId
  );
  res.status(200).json({ success: true, data });
}
export async function updateProjectController(
  req: Request, res: Response
) {
  const data = await service.updateProject(
    requireTenantContext(req),
    req.params.projectId,
    req.body
  );
  res.status(200).json({ success: true, data });
}
export async function listProjectMembersController(
  req: Request, res: Response
) {
  const data = await service.listProjectMembers(
    requireTenantContext(req), req.params.projectId
  );
  res.status(200).json({ success: true, data });
}
export async function addProjectMemberController(
  req: Request, res: Response
) {
  const data = await service.addProjectMember(
    requireTenantContext(req),
    req.params.projectId,
    req.body
  );
  res.status(200).json({ success: true, data });
}
export async function removeProjectMemberController(
  req: Request, res: Response
) {
  await service.removeProjectMember(
    requireTenantContext(req),
    req.params.projectId,
    req.params.membershipId
  );
  res.status(204).send();
}
