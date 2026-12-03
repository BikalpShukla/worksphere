import { z } from "zod";
import { AppError } from "../../../errors/AppError";
import {
  emailSchema,
  AUTH_VALIDATION_CONFIG,
} from "./auth.validation";
export const registerSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain at least 2 characters")
    .max(100, "Name is too long"),
  email: emailSchema,
  password: z
    .string()
    .refine(
      (password) => Array.from(password).length >= 15,
      {
        message: "Password must contain at least 15 characters",
      }
    )
    .refine(
      (password) =>
        Buffer.byteLength(password, "utf8") <=
        AUTH_VALIDATION_CONFIG.maxPasswordBytes,
      {
        message: "Password is too long",
      }
    ),
});
export type RegisterInput = z.infer<typeof registerSchema>;
export function validateRegisterInput(
  input: unknown
): RegisterInput {
  const result = registerSchema.safeParse(input);
  if (!result.success) {
    throw new AppError(
      "Invalid registration input",
      400,
      "INVALID_REGISTRATION_INPUT"
    );
  }
  return result.data;
}
