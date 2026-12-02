import multer from "multer";
import type {
  Request,
  Response,
  NextFunction,
} from "express";
import { AppError } from "../../../errors/AppError";
import {
  STORAGE_LIMITS,
} from "../../storage/config/storage.config";
import {
  requireTenantContext,
} from "../../authorization/middlewares/tenant.middleware";
import {
  authorizeUpload,
} from "../services/attachment.service";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: STORAGE_LIMITS.MAX_FILE_SIZE,
    files: 1,
    fields: 0,
    parts: 2,
    fieldNameSize: 100,
  },
});
let activeUploads = 0;
export async function requireAttachmentUploadAccess(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  await authorizeUpload(
    requireTenantContext(req),
    req.params.projectId,
    req.params.taskId
  );
  next();
}
export function parseAttachmentUpload(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.is("multipart/form-data")) {
    next(new AppError(
      "Multipart upload required",
      415,
      "MULTIPART_UPLOAD_REQUIRED"
    ));
    return;
  }
  if (
    activeUploads >=
    STORAGE_LIMITS.MAX_CONCURRENT_UPLOADS
  ) {
    next(new AppError(
      "Too many active uploads",
      429,
      "UPLOAD_LIMIT_REACHED"
    ));
    return;
  }
  activeUploads++;
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      activeUploads--;
    }
  };
  res.once("finish", release);
  res.once("close", release);
  upload.single("file")(req, res, error => {
    if (error instanceof multer.MulterError) {
      release();
      next(new AppError(
        "Invalid attachment upload",
        error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
        "INVALID_ATTACHMENT_UPLOAD"
      ));
      return;
    }
    if (error) {
      release();
      next(new AppError(
        "Attachment upload failed",
        400,
        "ATTACHMENT_UPLOAD_FAILED"
      ));
      return;
    }
    next();
  });
}
