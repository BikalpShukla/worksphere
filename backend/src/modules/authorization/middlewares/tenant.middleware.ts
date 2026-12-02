import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { AppError } from "../../../errors/AppError";

import {
  requireAuthContext,
} from "../../auth/middlewares/authenticate.middleware";

import {
  authorizeTenant,
} from "../services/tenant.service";

import type {
  TenantContext,
} from "../types/tenant-context.types";

export async function requireTenant(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = requireAuthContext(req);

    req.tenant = await authorizeTenant(
      auth.userId,
      req.params.organizationId
    );

    next();
  } catch (error) {
    next(error);
  }
}

export function requireTenantContext(
  req: Request
): TenantContext {

  if (!req.tenant) {
    throw new AppError(
      "Organization access denied",
      403,
      "TENANT_ACCESS_DENIED"
    );
  }

  return req.tenant;
}