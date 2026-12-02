import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  HeadBucketCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import {
  getSignedUrl,
} from "@aws-sdk/s3-request-presigner";
import {
  createHash,
} from "node:crypto";
import {
  getStorageConfig,
  STORAGE_LIMITS,
} from "../config/storage.config";
import {
  AppError,
} from "../../../errors/AppError";
let client: S3Client | undefined;
function getClient(): S3Client {
  if (!client) {
    const config = getStorageConfig();
    client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: true,
      maxAttempts: 3,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return client;
}
function requestOptions() {
  return {
    abortSignal: AbortSignal.timeout(
      STORAGE_LIMITS.REQUEST_TIMEOUT_MS
    ),
  };
}
export async function checkStorageHealth(): Promise<void> {
  const config = getStorageConfig();
  try {
    await getClient().send(
      new HeadBucketCommand({
        Bucket: config.bucket,
      }),
      requestOptions()
    );
  } catch {
    throw new Error("STORAGE_UNAVAILABLE");
  }
}
export async function uploadObject(
  storageKey: string,
  content: Buffer
) {
  if (
    content.length === 0 ||
    content.length > STORAGE_LIMITS.MAX_FILE_SIZE
  ) {
    throw new AppError(
      "Invalid attachment size",
      400,
      "INVALID_ATTACHMENT_SIZE"
    );
  }
  const config = getStorageConfig();
  const checksum = createHash("sha256")
    .update(content)
    .digest("hex");
  try {
    await getClient().send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: storageKey,
        Body: content,
        ContentLength: content.length,
        ContentType: "application/octet-stream",
        ContentDisposition: "attachment",
        Metadata: {
          sha256: checksum,
        },
      }),
      requestOptions()
    );
    const metadata = await getClient().send(
      new HeadObjectCommand({
        Bucket: config.bucket,
        Key: storageKey,
      }),
      requestOptions()
    );
    if (
      metadata.ContentLength !== content.length ||
      metadata.Metadata?.sha256 !== checksum
    ) {
      throw new Error("STORAGE_VERIFICATION_FAILED");
    }
    return {
      fileSize: content.length,
      checksum,
    };
  } catch {
    throw new AppError(
      "Attachment storage unavailable",
      503,
      "STORAGE_UPLOAD_FAILED"
    );
  }
}
export async function deleteObject(
  storageKey: string
): Promise<void> {
  const config = getStorageConfig();
  try {
    await getClient().send(
      new DeleteObjectCommand({
        Bucket: config.bucket,
        Key: storageKey,
      }),
      requestOptions()
    );
  } catch {
    throw new AppError(
      "Attachment deletion failed",
      503,
      "STORAGE_DELETE_FAILED"
    );
  }
}
export async function createDownloadUrl(
  storageKey: string
): Promise<string> {
  const config = getStorageConfig();
  try {
    return await getSignedUrl(
      getClient(),
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: storageKey,
        ResponseContentType: "application/octet-stream",
        ResponseContentDisposition: "attachment",
      }),
      {
        expiresIn:
          STORAGE_LIMITS.DOWNLOAD_URL_EXPIRY_SECONDS,
      }
    );
  } catch {
    throw new AppError(
      "Attachment download unavailable",
      503,
      "STORAGE_DOWNLOAD_FAILED"
    );
  }
}
export function closeStorageClient(): void {
  client?.destroy();
  client = undefined;
}
export async function inspectStorageObject(
  storageKey: string
): Promise<{
  fileSize: number;
  checksum: string | null;
} | null> {
  const config = getStorageConfig();
  try {
    const metadata = await getClient().send(
      new HeadObjectCommand({
        Bucket: config.bucket,
        Key: storageKey,
      }),
      requestOptions()
    );
    if (typeof metadata.ContentLength !== "number") {
      throw new Error("INVALID_STORAGE_METADATA");
    }
    return {
      fileSize: metadata.ContentLength,
      checksum: metadata.Metadata?.sha256 ?? null,
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "$metadata" in error
    ) {
      const metadata = error.$metadata as {
        httpStatusCode?: number;
      };
      if (metadata.httpStatusCode === 404) {
        return null;
      }
    }
    throw new AppError(
      "Attachment inspection failed",
      503,
      "STORAGE_INSPECTION_FAILED"
    );
  }
}
