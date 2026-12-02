// import { Router } from "express";
// import healthRoutes from "../modules/health/health.routes";

// const router = Router();

// router.get("/", (_req, res) => {
//   res.status(200).json({
//     success: true,
//     message: "Welcome to WorkSphere API",
//     version: "v1",
//   });
// });

// // Health check routes
// router.use("/health", healthRoutes);

// export default router;

import { Router } from "express";
import healthRoutes from "../modules/health/health.routes";
import authRoutes from "../modules/auth/routes/auth.routes";
import membershipRoutes from "../modules/authorization/routes/membership.routes";

const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to WorkSphere API",
    version: "v1",
  });
});

// Health check routes
router.use("/health", healthRoutes);

// Authentication routes
router.use("/auth", authRoutes);

router.use("/auth/memberships", membershipRoutes);

export default router;