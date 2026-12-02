import { Router } from "express";

import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";

import {
  getMembershipsController,
} from "../controllers/membership.controller";

const router = Router();

router.get(
  "/",
  authenticate,
  getMembershipsController
);

export default router;