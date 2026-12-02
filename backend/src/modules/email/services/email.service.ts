import nodemailer from "nodemailer";
import { z } from "zod";
import {
  getEmailConfig,
  isEmailEnabled,
} from "../config/email.config";
const emailMessageSchema = z.strictObject({
  to: z.email(),
  subject: z.string().trim()
    .min(1).max(200)
    .refine(value => !/[\r\n]/.test(value)),
  text: z.string().min(1).max(20000),
  messageId: z.uuid(),
});
export type EmailMessage =
  z.infer<typeof emailMessageSchema>;
export async function sendEmail(
  input: EmailMessage
): Promise<void> {
  if (!isEmailEnabled()) {
    throw new Error("EMAIL_DELIVERY_DISABLED");
  }
  const message = emailMessageSchema.parse(input);
  const config = getEmailConfig();
  const transporter = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    requireTLS: !config.SMTP_SECURE,
    auth: {
      user: config.SMTP_USER,
      pass: config.SMTP_PASSWORD,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    tls: {
      rejectUnauthorized: true,
      minVersion: "TLSv1.2",
    },
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    const result = await transporter.sendMail({
      from: config.SMTP_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      messageId:
        `<${message.messageId}@${config.SMTP_FROM.split("@")[1]}>`,
    });
    if (result.accepted.length !== 1) {
      throw new Error("EMAIL_RECIPIENT_REJECTED");
    }
  } catch {
    throw new Error("EMAIL_DELIVERY_FAILED");
  } finally {
    transporter.close();
  }
}
