import {
  createHash,
  randomBytes,
} from "node:crypto";
export const EMAIL_VERIFICATION_TTL_MS =
  30 * 60 * 1000;
export function hashEmailVerificationToken(
  token: string
): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}
export function generateEmailVerificationToken(
  now = new Date()
) {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashEmailVerificationToken(token),
    expiresAt: new Date(
      now.getTime() + EMAIL_VERIFICATION_TTL_MS
    ),
  };
}
