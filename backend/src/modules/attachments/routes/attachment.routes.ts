import { Router } from "express";
import {
  authenticate,
} from "../../auth/middlewares/authenticate.middleware";
import {
  requireTenant,
} from "../../authorization/middlewares/tenant.middleware";
import {
  requireAttachmentUploadAccess,
  parseAttachmentUpload,
} from "../middlewares/upload.middleware";
import * as controller from
  "../controllers/attachment.controller";
const router = Router({
  mergeParams: true,
});
router.use(authenticate, requireTenant);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
router.get(
  "/",
  controller.listAttachmentsController
);
router.post(
  "/",
  requireAttachmentUploadAccess,
  parseAttachmentUpload,
  controller.uploadAttachmentController
);
router.get(
  "/:attachmentId/download",
  controller.downloadAttachmentController
);
router.get(
  "/:attachmentId",
  controller.getAttachmentController
);
router.delete(
  "/:attachmentId",
  controller.deleteAttachmentController
);
export default router;
