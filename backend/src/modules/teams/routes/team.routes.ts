import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import {
  listTeamsController,
  getTeamController,
  createTeamController,
  updateTeamController,
  addTeamMemberController,
  removeTeamMemberController,
} from "../controllers/team.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", listTeamsController);
router.post("/", createTeamController);
router.get("/:teamId", getTeamController);
router.patch("/:teamId", updateTeamController);
router.post(
  "/:teamId/members",
  addTeamMemberController
);
router.delete(
  "/:teamId/members/:membershipId",
  removeTeamMemberController
);
export default router;
