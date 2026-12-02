import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import * as controller from "../controllers/milestone.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", controller.listMilestonesController);
router.post("/", controller.createMilestoneController);
router.get(
  "/:milestoneId",
  controller.getMilestoneController
);
router.patch(
  "/:milestoneId",
  controller.updateMilestoneController
);
export default router;
