import { Router } from "express";
import healthRoutes from "../modules/health/health.routes";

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

export default router;