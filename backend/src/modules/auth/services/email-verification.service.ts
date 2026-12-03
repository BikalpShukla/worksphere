import { randomUUID } from "node:crypto";
import { prisma } from "../../../config/database";
import { env } from "../../../config/env";
import { AppError } from "../../../errors/AppError";
import {
  sendEmail,
} from "../../email/services/email.service";
import {
  isEmailEnabled,
} from "../../email/config/email.config";
import {
  emailVerificationTemplate,
} from "../../email/templates/email-verification.template";
import {
  validateRequestEmailVerification,
  validateVerifyEmail,
} from "../validations/email-verification.validation";
import {
  generateEmailVerificationToken,
  hashEmailVerificationToken,
} from "../utils/email-verification-token.util";
import {
  storeEmailVerificationToken,
  findValidEmailVerificationToken,
  completeEmailVerification,
} from "../repositories/email-verification.repository";
import {
  hashPassword,
} from "../utils/password.util";
export async function requestEmailVerification(
  input: unknown
): Promise<void> {
  const { email } =
    validateRequestEmailVerification(input);
  if (!isEmailEnabled()) {
    throw new AppError(
      "Email verification is temporarily unavailable",
      503,
      "EMAIL_VERIFICATION_UNAVAILABLE"
    );
  }
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    return;
  }
  const now = new Date();
  const verification =
    generateEmailVerificationToken(now);
  const verificationUrl = new URL(
    "/verify-email",
    env.CORS_ORIGIN
  );
  verificationUrl.hash =
    `token=${verification.token}`;
  const stored =
    await storeEmailVerificationToken({
      email,
      tokenHash: verification.tokenHash,
      expiresAt: verification.expiresAt,
      now,
    });
  if (!stored) {
    return;
  }
  const template = emailVerificationTemplate(
    verificationUrl.toString()
  );
  try {
    await sendEmail({
      to: email,
      subject: template.subject,
      text: template.text,
      messageId: randomUUID(),
    });
  } catch {
    // Preserve the resend cooldown and avoid exposing
    // account existence through delivery failure responses.
    console.warn("Email verification delivery failed");
    return;
  }
}
export async function verifyEmail(
  input: unknown
): Promise<void> {
  const credentials = validateVerifyEmail(input);
  const tokenHash = hashEmailVerificationToken(
    credentials.token
  );
  const verification =
    await findValidEmailVerificationToken(tokenHash);
  if (!verification) {
    throw new AppError(
      "Invalid or expired verification link",
      400,
      "INVALID_EMAIL_VERIFICATION_TOKEN"
    );
  }
  const passwordHash = await hashPassword(
    credentials.password
  );
  const completed =
    await completeEmailVerification({
      tokenHash,
      name: credentials.name,
      passwordHash,
    });
  if (!completed) {
    throw new AppError(
      "Unable to complete email verification",
      400,
      "EMAIL_VERIFICATION_FAILED"
    );
  }
}
