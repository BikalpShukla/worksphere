import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import * as controller from "../controllers/comment.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", controller.listCommentsController);
router.post("/", controller.createCommentController);
export default router;
