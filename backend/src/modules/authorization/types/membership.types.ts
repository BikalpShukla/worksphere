import type {
  OrganizationRole,
} from "../../../generated/prisma/enums";

export interface UserMembership {
  readonly membershipId: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly organizationSlug: string;
  readonly role: OrganizationRole;
}

export interface MembershipListResult {
  readonly memberships: readonly UserMembership[];
}