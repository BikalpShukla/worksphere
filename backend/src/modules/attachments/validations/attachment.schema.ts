import { z } from "zod";
export const ALLOWED_ATTACHMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;
export const attachmentIdSchema = z.uuid();
export const attachmentUploadSchema = z.strictObject({
  fileName: z.string()
    .trim()
    .min(1)
    .max(255)
    .refine(
      value =>
        !/[<>:"/\\|?*\x00-\x1F\x7F]/.test(value) &&
        !value.startsWith(".") &&
        !value.endsWith("."),
      "Invalid file name"
    ),
  mimeType: z.enum(ALLOWED_ATTACHMENT_TYPES),
});
export const attachmentListSchema = z.strictObject({
  page: z.coerce.number()
    .int()
    .min(1)
    .max(10000)
    .default(1),
  limit: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(20),
});
export type AttachmentUploadInput =
  z.infer<typeof attachmentUploadSchema>;
export type AttachmentListInput =
  z.infer<typeof attachmentListSchema>;
