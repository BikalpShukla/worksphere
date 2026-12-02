import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  requireAuthContext,
} from "../../auth/middlewares/authenticate.middleware";

import {
  getUserMemberships,
} from "../services/membership.service";

export async function getMembershipsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = requireAuthContext(req);

    const result = await getUserMemberships(
      auth.userId
    );

    res.status(200).json({
      success: true,
      message: "Memberships retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}