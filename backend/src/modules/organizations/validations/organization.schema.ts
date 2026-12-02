import { z } from "zod";
export const createOrganizationSchema = z.strictObject({
  name: z.string().trim().min(2).max(150),
  slug: z.string().trim().toLowerCase()
    .min(2).max(150)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(5000).optional(),
});
export const updateOrganizationSchema = z.strictObject({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim()
    .max(5000).nullable().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required"
);
export type CreateOrganizationInput =
  z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput =
  z.infer<typeof updateOrganizationSchema>;
