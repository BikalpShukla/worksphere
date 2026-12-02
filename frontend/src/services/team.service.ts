import { z } from "zod";
import type { AppStore } from "@/store";
import { authenticatedRequest } from "@/lib/authenticated-api-client";
import { businessRequest, organizationPath } from "@/lib/business-api";
import { ORGANIZATION_ROLES } from "@/types/auth.types";
import {
  teamSchema,
  createTeamSchema,
  updateTeamSchema,
  type CreateTeamInput,
  type UpdateTeamInput,
} from "@/types/business.types";
const teamMemberSchema = z.object({
  id: z.uuid(),
  membershipId: z.uuid(),
  createdAt: z.string(),
  membership: z.object({
    role: z.enum(ORGANIZATION_ROLES),
    user: z.object({
      id: z.uuid(),
      name: z.string(),
    }),
  }),
});
const teamDetailsSchema = teamSchema.extend({
  members: z.array(teamMemberSchema),
});
function teamsPath(organizationId: string) {
  return `${organizationPath(organizationId)}/teams`;
}
function teamPath(organizationId: string, teamId: string) {
  return `${teamsPath(organizationId)}/${z.uuid().parse(teamId)}`;
}
export function getTeams(
  store: AppStore,
  organizationId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    teamsPath(organizationId),
    z.array(teamSchema),
    { signal }
  );
}
export function getTeam(
  store: AppStore,
  organizationId: string,
  teamId: string,
  signal?: AbortSignal
) {
  return businessRequest(
    store,
    teamPath(organizationId, teamId),
    teamDetailsSchema,
    { signal }
  );
}
export function createTeam(
  store: AppStore,
  organizationId: string,
  input: CreateTeamInput
) {
  return businessRequest(
    store,
    teamsPath(organizationId),
    teamSchema,
    {
      method: "POST",
      body: createTeamSchema.parse(input),
    }
  );
}
export function updateTeam(
  store: AppStore,
  organizationId: string,
  teamId: string,
  input: UpdateTeamInput
) {
  return businessRequest(
    store,
    teamPath(organizationId, teamId),
    teamSchema,
    {
      method: "PATCH",
      body: updateTeamSchema.parse(input),
    }
  );
}
export function addTeamMember(
  store: AppStore,
  organizationId: string,
  teamId: string,
  membershipId: string
) {
  return businessRequest(
    store,
    `${teamPath(organizationId, teamId)}/members`,
    z.object({
      id: z.uuid(),
      membershipId: z.uuid(),
    }),
    {
      method: "POST",
      body: {
        membershipId: z.uuid().parse(membershipId),
      },
    }
  );
}
export function removeTeamMember(
  store: AppStore,
  organizationId: string,
  teamId: string,
  membershipId: string
) {
  return authenticatedRequest(
    store,
    `${teamPath(organizationId, teamId)}/members/${z.uuid().parse(membershipId)}`,
    z.undefined(),
    { method: "DELETE" }
  );
}
