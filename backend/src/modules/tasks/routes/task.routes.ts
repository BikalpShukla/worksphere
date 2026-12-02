import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import * as controller from "../controllers/task.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", controller.listTasksController);
router.post("/", controller.createTaskController);
router.get(
  "/:taskId",
  controller.getTaskController
);
router.patch(
  "/:taskId",
  controller.updateTaskController
);
export default router;
