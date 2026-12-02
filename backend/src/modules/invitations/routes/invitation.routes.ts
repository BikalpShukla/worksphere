import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import {
  listInvitationsController,
  createInvitationController,
  revokeInvitationController,
  acceptInvitationController,
} from "../controllers/invitation.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", listInvitationsController);
router.post("/", createInvitationController);
router.delete(
  "/:invitationId",
  revokeInvitationController
);
export const invitationAcceptanceRouter = Router();
invitationAcceptanceRouter.post(
  "/accept",
  authenticate,
  acceptInvitationController
);
export default router;
