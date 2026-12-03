import type {
  Request,
  Response,
} from "express";
import { AppError } from "../../../errors/AppError";
import {
  requestEmailVerification,
  verifyEmail,
} from "../services/email-verification.service";
function requireJson(req: Request): void {
  if (!req.is("application/json")) {
    throw new AppError(
      "Content-Type must be application/json",
      415,
      "UNSUPPORTED_MEDIA_TYPE"
    );
  }
}
export async function requestEmailVerificationController(
  req: Request,
  res: Response
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  requireJson(req);
  await requestEmailVerification(req.body);
  res.status(202).json({
    success: true,
    message:
      "If eligible, a verification email will be sent.",
    data: {
      accepted: true,
    },
  });
}
export async function verifyEmailController(
  req: Request,
  res: Response
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  requireJson(req);
  await verifyEmail(req.body);
  res.status(201).json({
    success: true,
    message: "Account verified and created successfully",
    data: {
      verified: true,
      registered: true,
    },
  });
}
