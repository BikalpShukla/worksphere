import { z } from "zod";
const smtpSchema = z.object({
  SMTP_HOST: z.string().trim().min(1).max(255),
  SMTP_PORT: z.coerce.number()
    .int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(["true", "false"])
    .default("false")
    .transform(value => value === "true"),
  SMTP_USER: z.string().min(1),
  SMTP_PASSWORD: z.string().min(1),
  SMTP_FROM: z.email(),
});
export function isEmailEnabled(): boolean {
  return process.env.EMAIL_ENABLED === "true";
}
export function getEmailConfig() {
  const result = smtpSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error("INVALID_SMTP_CONFIGURATION");
  }
  return result.data;
}
