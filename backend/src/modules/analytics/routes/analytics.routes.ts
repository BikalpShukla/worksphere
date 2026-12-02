import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import {
  analyticsController,
} from "../controllers/analytics.controller";
const router = Router({ mergeParams: true });
router.use(authenticate, requireTenant);
router.use(rateLimit({
  windowMs: 60000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many analytics requests",
    code: "RATE_LIMIT_EXCEEDED",
  },
}));
router.get("/:report", analyticsController);
export default router;
