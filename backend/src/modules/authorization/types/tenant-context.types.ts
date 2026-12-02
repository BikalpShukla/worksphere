import type {
  OrganizationRole,
} from "../../../generated/prisma/enums";

export interface TenantContext {
  readonly organizationId: string;
  readonly membershipId: string;
  readonly userId: string;
  readonly role: OrganizationRole;
}