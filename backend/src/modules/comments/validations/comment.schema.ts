import { z } from "zod";
export const createCommentSchema = z.strictObject({
  content: z.string().trim().min(1).max(10000),
});
export const commentListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CreateCommentInput =
  z.infer<typeof createCommentSchema>;
export type CommentListInput =
  z.infer<typeof commentListSchema>;
