import type { Request, Response } from "express";
import { AppError } from "../../../errors/AppError";
export async function registerController(
  req: Request,
  res: Response
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  if (!req.is("application/json")) {
    throw new AppError(
      "Content-Type must be application/json",
      415,
      "UNSUPPORTED_MEDIA_TYPE"
    );
  }
  throw new AppError(
    "Email verification is required before creating an account",
    410,
    "EMAIL_VERIFICATION_REQUIRED"
  );
}
