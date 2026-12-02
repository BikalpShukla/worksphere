import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import {
  listController,
} from "../controllers/audit.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.get("/", listController);
export default router;
