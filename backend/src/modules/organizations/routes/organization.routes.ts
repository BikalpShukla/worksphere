import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import {
  listOrganizationsController,
  createOrganizationController,
  getOrganizationController,
  updateOrganizationController,
} from "../controllers/organization.controller";
const router = Router();
router.use(authenticate);
router.get("/", listOrganizationsController);
router.post("/", createOrganizationController);
router.get(
  "/:organizationId",
  requireTenant,
  getOrganizationController
);
router.patch(
  "/:organizationId",
  requireTenant,
  updateOrganizationController
);
export default router;
