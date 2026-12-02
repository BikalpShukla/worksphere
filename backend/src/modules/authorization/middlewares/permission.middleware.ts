import type {
  Request,
  Response,
  NextFunction,
  RequestHandler,
} from "express";

import { AppError } from "../../../errors/AppError";

import {
  requireAuthContext,
} from "../../auth/middlewares/authenticate.middleware";

import {
  requireTenantContext,
} from "./tenant.middleware";

import {
  assertPermission,
} from "../services/permission.service";

import type {
  Permission,
} from "../config/permissions.config";

export function requirePermission(
  permission: Permission
): RequestHandler {

  return (
    req: Request,
    _res: Response,
    next: NextFunction
  ): void => {
    try {
      const auth = requireAuthContext(req);
      const tenant = requireTenantContext(req);

      if (tenant.userId !== auth.userId) {
        throw new AppError(
          "Organization access denied",
          403,
          "TENANT_ACCESS_DENIED"
        );
      }

      assertPermission(
        tenant.role,
        permission
      );

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requirePlatformAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  try {
    const auth = requireAuthContext(req);

    if (!auth.user.isPlatformAdmin) {
      throw new AppError(
        "Platform administrator access required",
        403,
        "PLATFORM_ADMIN_REQUIRED"
      );
    }

    next();
  } catch (error) {
    next(error);
  }
}