import { z } from "zod";
const storageConfigSchema = z.object({
  STORAGE_ENDPOINT: z.url(),
  STORAGE_REGION: z.string().trim().min(1),
  STORAGE_BUCKET: z.string().trim().min(3).max(63),
  MINIO_ROOT_USER: z.string().min(3),
  MINIO_ROOT_PASSWORD: z.string().min(16),
});
export const STORAGE_LIMITS = {
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  REQUEST_TIMEOUT_MS: 30000,
  MAX_CONCURRENT_UPLOADS: 5,
  DOWNLOAD_URL_EXPIRY_SECONDS: 60,
} as const;
export function getStorageConfig() {
  const parsed = storageConfigSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("INVALID_STORAGE_CONFIGURATION");
  }
  const data = parsed.data;
  const endpoint = new URL(data.STORAGE_ENDPOINT);
  if (
    !["http:", "https:"].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  ) {
    throw new Error("INVALID_STORAGE_ENDPOINT");
  }
  if (
    process.env.NODE_ENV === "production" &&
    endpoint.protocol !== "https:"
  ) {
    throw new Error("SECURE_STORAGE_ENDPOINT_REQUIRED");
  }
  return {
    endpoint: endpoint.toString(),
    region: data.STORAGE_REGION,
    bucket: data.STORAGE_BUCKET,
    accessKeyId: data.MINIO_ROOT_USER,
    secretAccessKey: data.MINIO_ROOT_PASSWORD,
  };
}
