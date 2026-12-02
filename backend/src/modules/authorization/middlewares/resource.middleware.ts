import type {
  Request,
  RequestHandler,
} from "express";

import { z } from "zod";

import { AppError } from "../../../errors/AppError";

import {
  requireAuthContext,
} from "../../auth/middlewares/authenticate.middleware";

import {
  requireTenantContext,
} from "./tenant.middleware";

import {
  authorizeProject,
  authorizeTask,
} from "../services/resource.service";

type ResourceAction = "read" | "update";

// ==========================================
// 1. Verify trusted authorization context
// ==========================================

function getTrustedTenant(req: Request) {
  const auth = requireAuthContext(req);
  const tenant = requireTenantContext(req);

  if (auth.userId !== tenant.userId) {
    throw new AppError(
      "Organization access denied",
      403,
      "TENANT_ACCESS_DENIED"
    );
  }

  return tenant;
}

// ==========================================
// 2. Project authorization
// ==========================================

export function requireProjectAccess(
  action: ResourceAction
): RequestHandler {
  return async (req, _res, next) => {
    try {
      const tenant = getTrustedTenant(req);

      await authorizeProject(
        tenant,
        req.params.projectId,
        action
      );

      next();
    } catch (error) {
      next(error);
    }
  };
}

// ==========================================
// 3. Task authorization
// ==========================================

export function requireTaskAccess(
  action: ResourceAction
): RequestHandler {
  return async (req, _res, next) => {
    try {
      const tenant = getTrustedTenant(req);

      const task = await authorizeTask(
        tenant,
        req.params.taskId,
        action
      );

      const routeProjectId = req.params.projectId;

      if (routeProjectId !== undefined) {
        const parsed =
          z.uuid().safeParse(routeProjectId);

        if (!parsed.success) {
          throw new AppError(
            "Invalid resource identifier",
            400,
            "INVALID_RESOURCE_ID"
          );
        }

        if (
          parsed.data.toLowerCase() !==
          task.projectId.toLowerCase()
        ) {
          throw new AppError(
            "Resource not found",
            404,
            "RESOURCE_NOT_FOUND"
          );
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}