import { z } from "zod";

import { AppError } from "../../../errors/AppError";

import {
  findActiveUserMemberships,
} from "../repositories/tenant.repository";

import type {
  MembershipListResult,
} from "../types/membership.types";

const userIdSchema = z.uuid();

export async function getUserMemberships(
  userId: string
): Promise<MembershipListResult> {
  const result = userIdSchema.safeParse(userId);

  if (!result.success) {
    throw new AppError(
      "Authentication required",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  const memberships =
    await findActiveUserMemberships(result.data);

  return {
    memberships,
  };
}