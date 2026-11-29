import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { AppError } from "../errors/AppError";

export function notFoundMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(
    new AppError(
      `Route ${req.method} ${req.path} not found`,
      404,
      "ROUTE_NOT_FOUND"
    )
  );
}