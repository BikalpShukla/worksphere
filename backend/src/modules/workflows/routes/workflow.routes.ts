import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import * as controller from "../controllers/workflow.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", controller.listController);
router.get("/:workflowId", controller.findController);
router.post("/", controller.createController);
router.patch("/:workflowId", controller.updateController);
export default router;
