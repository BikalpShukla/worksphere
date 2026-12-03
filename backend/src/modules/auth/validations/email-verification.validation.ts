import { z } from "zod";
import { AppError } from "../../../errors/AppError";
import { emailSchema } from "./auth.validation";
import { registerSchema } from "./register.validation";
export const requestEmailVerificationSchema =
  z.strictObject({
    email: emailSchema,
  });
export const verifyEmailSchema = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  name: registerSchema.shape.name,
  password: registerSchema.shape.password,
});
export type RequestEmailVerificationInput =
  z.infer<typeof requestEmailVerificationSchema>;
export type VerifyEmailInput =
  z.infer<typeof verifyEmailSchema>;
export function validateRequestEmailVerification(
  input: unknown
): RequestEmailVerificationInput {
  const result =
    requestEmailVerificationSchema.safeParse(input);
  if (!result.success) {
    throw new AppError(
      "Invalid email verification request",
      400,
      "INVALID_EMAIL_VERIFICATION_REQUEST"
    );
  }
  return result.data;
}
export function validateVerifyEmail(
  input: unknown
): VerifyEmailInput {
  const result = verifyEmailSchema.safeParse(input);
  if (!result.success) {
    throw new AppError(
      "Invalid email verification input",
      400,
      "INVALID_EMAIL_VERIFICATION_INPUT"
    );
  }
  return result.data;
}
