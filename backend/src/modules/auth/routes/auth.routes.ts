import { Router } from "express";
import {
  requestEmailVerificationController,
  verifyEmailController,
} from "../controllers/email-verification.controller";

import { registerController } from "../controllers/registration.controller";

import {
  loginController,
  refreshController,
  logoutController,
  logoutAllController,
} from "../controllers/auth.controller";

import {
  authRateLimiter,
} from "../middlewares/auth-rate-limit.middleware";

import {
  authOriginMiddleware,
} from "../middlewares/auth-origin.middleware";

import {
  authenticate,
} from "../middlewares/authenticate.middleware";

const router = Router();

// ==========================================
// Public authentication routes
// ==========================================

router.post(
  "/request-verification",
  authOriginMiddleware,
  authRateLimiter,
  requestEmailVerificationController
);
router.post(
  "/resend-verification",
  authOriginMiddleware,
  authRateLimiter,
  requestEmailVerificationController
);
router.post(
  "/verify-email",
  authOriginMiddleware,
  authRateLimiter,
  verifyEmailController
);
router.post(
  "/register",
  authOriginMiddleware,
  authRateLimiter,
  registerController
);
router.post(
  "/login",
  authOriginMiddleware,
  authRateLimiter,
  loginController
);

router.post(
  "/refresh",
  authOriginMiddleware,
  authRateLimiter,
  refreshController
);

// ==========================================
// Protected authentication routes
// ==========================================

router.post(
  "/logout",
  authOriginMiddleware,
  authenticate,
  logoutController
);

router.post(
  "/logout-all",
  authOriginMiddleware,
  authenticate,
  logoutAllController
);

export default router;