import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import * as controller from "../controllers/project.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", controller.listProjectsController);
router.post("/", controller.createProjectController);
router.get(
  "/:projectId",
  controller.getProjectController
);
router.patch(
  "/:projectId",
  controller.updateProjectController
);
router.get(
  "/:projectId/members",
  controller.listProjectMembersController
);
router.post(
  "/:projectId/members",
  controller.addProjectMemberController
);
router.delete(
  "/:projectId/members/:membershipId",
  controller.removeProjectMemberController
);
export default router;
