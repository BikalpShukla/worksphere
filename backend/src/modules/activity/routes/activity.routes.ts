import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import * as controller from "../controllers/activity.controller";
export const projectActivityRouter =
  Router({ mergeParams: true });
export const taskActivityRouter =
  Router({ mergeParams: true });
projectActivityRouter.use(
  authenticate, requireTenant
);
taskActivityRouter.use(
  authenticate, requireTenant
);
projectActivityRouter.get(
  "/",
  controller.listProjectActivityController
);
taskActivityRouter.get(
  "/",
  controller.listTaskActivityController
);
