import { z } from "zod";

import { AppError } from "../../../errors/AppError";

import {
  findActiveTenantMembership,
} from "../repositories/tenant.repository";

import type {
  TenantContext,
} from "../types/tenant-context.types";

const organizationIdSchema = z.uuid();

export async function authorizeTenant(
  userId: string,
  organizationId: unknown
): Promise<TenantContext> {

  const parsed =
    organizationIdSchema.safeParse(organizationId);

  if (!parsed.success) {
    throw new AppError(
      "Invalid organization identifier",
      400,
      "INVALID_ORGANIZATION_ID"
    );
  }

  const tenant = await findActiveTenantMembership(
    userId,
    parsed.data
  );

  if (!tenant) {
    throw new AppError(
      "Organization access denied",
      403,
      "TENANT_ACCESS_DENIED"
    );
  }

  return tenant;
}