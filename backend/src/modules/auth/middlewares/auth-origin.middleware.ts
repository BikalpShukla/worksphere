import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { env } from "../../../config/env";
import { AppError } from "../../../errors/AppError";

export function authOriginMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const origin = req.get("Origin");

  if (
    origin !== undefined &&
    origin !== env.CORS_ORIGIN
  ) {
    next(
      new AppError(
        "Request origin is not allowed",
        403,
        "AUTH_ORIGIN_NOT_ALLOWED"
      )
    );

    return;
  }

  next();
}