import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import * as controller from "../controllers/notification.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", controller.listNotificationsController);
router.get(
  "/unread-count",
  controller.getUnreadCountController
);
router.patch(
  "/read-all",
  controller.markAllAsReadController
);
router.patch(
  "/:notificationId/read",
  controller.markAsReadController
);
export default router;
