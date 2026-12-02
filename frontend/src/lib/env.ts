import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_API_BASE_URL: z
    .url()
    .refine((value) => {
      if (!URL.canParse(value)) {
        return false;
      }

      const url = new URL(value);

      return (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash
      );
    }, "Invalid API base URL"),
});

const result = envSchema.safeParse({
  NEXT_PUBLIC_API_BASE_URL:
    process.env.NEXT_PUBLIC_API_BASE_URL,
});

if (!result.success) {
  throw new Error(
    "Invalid frontend environment configuration"
  );
}

export const env = Object.freeze({
  API_BASE_URL:
    result.data.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, ""),
});