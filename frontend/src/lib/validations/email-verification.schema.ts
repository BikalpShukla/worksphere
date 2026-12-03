import { z } from "zod";
export const requestVerificationSchema = z.object({
  email: z.string()
    .trim()
    .max(254, "Email address is too long")
    .pipe(z.email("Enter a valid email address"))
    .transform((value) => value.toLowerCase()),
});
export const verificationTokenSchema = z.string()
  .regex(
    /^[a-f0-9]{64}$/,
    "Invalid verification link"
  );
export const completeVerificationSchema = z.object({
  name: z.string()
    .trim()
    .min(2, "Enter your full name")
    .max(100, "Name is too long"),
  password: z.string()
    .refine(
      (value) => Array.from(value).length >= 15,
      "Password must contain at least 15 characters"
    )
    .refine(
      (value) => new TextEncoder().encode(value).length <= 1024,
      "Password is too long"
    ),
  confirmPassword: z.string()
    .min(1, "Confirm your password"),
}).refine(
  (data) => data.password === data.confirmPassword,
  {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  }
);
export type RequestVerificationFormData =
  z.infer<typeof requestVerificationSchema>;
export type CompleteVerificationFormData =
  z.infer<typeof completeVerificationSchema>;
