import { z } from "zod";
import { AppError } from "../../../errors/AppError";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import * as repository from "../repositories/team.repository";
import {
  createTeamSchema,
  updateTeamSchema,
  addTeamMemberSchema,
} from "../validations/team.schema";
function validateId(input: unknown): string {
  const result = z.uuid().safeParse(input);
  if (!result.success) {
    throw new AppError(
      "Invalid resource identifier",
      400,
      "INVALID_RESOURCE_ID"
    );
  }
  return result.data;
}
function invalidData(): never {
  throw new AppError(
    "Invalid team data", 400, "INVALID_TEAM_DATA"
  );
}
function handleDatabaseError(error: unknown): never {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error
  ) {
    if (error.code === "P2002") {
      throw new AppError(
        "Team name already exists",
        409,
        "TEAM_NAME_EXISTS"
      );
    }
    if (error.code === "P2025") {
      throw new AppError(
        "Team not found", 404, "TEAM_NOT_FOUND"
      );
    }
  }
  throw error;
}
export function listTeams(tenant: TenantContext) {
  assertPermission(tenant.role, PERMISSIONS.TEAM_READ);
  return repository.listTeams(tenant.organizationId);
}
export async function getTeam(
  tenant: TenantContext,
  teamId: unknown
) {
  assertPermission(tenant.role, PERMISSIONS.TEAM_READ);
  const team = await repository.findTeam(
    tenant.organizationId,
    validateId(teamId)
  );
  if (!team) {
    throw new AppError(
      "Team not found", 404, "TEAM_NOT_FOUND"
    );
  }
  return team;
}
export async function createTeam(
  tenant: TenantContext,
  input: unknown
) {
  assertPermission(tenant.role, PERMISSIONS.TEAM_MANAGE);
  const parsed = createTeamSchema.safeParse(input);
  if (!parsed.success) {
    invalidData();
  }
  try {
    return await repository.createTeam(
      tenant.organizationId,
      parsed.data
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function updateTeam(
  tenant: TenantContext,
  teamId: unknown,
  input: unknown
) {
  assertPermission(tenant.role, PERMISSIONS.TEAM_MANAGE);
  const id = validateId(teamId);
  const parsed = updateTeamSchema.safeParse(input);
  if (!parsed.success) {
    invalidData();
  }
  try {
    return await repository.updateTeam(
      tenant.organizationId,
      id,
      parsed.data
    );
  } catch (error) {
    handleDatabaseError(error);
  }
}
export async function addTeamMember(
  tenant: TenantContext,
  teamId: unknown,
  input: unknown
) {
  assertPermission(tenant.role, PERMISSIONS.TEAM_MANAGE);
  const id = validateId(teamId);
  const parsed = addTeamMemberSchema.safeParse(input);
  if (!parsed.success) {
    invalidData();
  }
  return repository.addTeamMember(
    tenant.organizationId,
    id,
    parsed.data.membershipId
  );
}
export async function removeTeamMember(
  tenant: TenantContext,
  teamId: unknown,
  membershipId: unknown
) {
  assertPermission(tenant.role, PERMISSIONS.TEAM_MANAGE);
  await repository.removeTeamMember(
    tenant.organizationId,
    validateId(teamId),
    validateId(membershipId)
  );
}
