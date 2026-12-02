export const attachmentTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
  "text/csv",
] as const;
export const attachmentSizeLimit = 10 * 1024 * 1024;
export function validateAttachment(file: File): void {
  if (file.size === 0) {
    throw new Error("Empty files are not allowed.");
  }
  if (file.size > attachmentSizeLimit) {
    throw new Error("File size must not exceed 10 MB.");
  }
  if (!attachmentTypes.some(type => type === file.type)) {
    throw new Error("Unsupported file type.");
  }
}
export function canUploadAttachment(workspace: string): boolean {
  return ["organization", "manager", "member"].includes(workspace);
}
export function canDeleteAttachment(
  workspace: string,
  uploaderId: string,
  membershipId?: string | null
): boolean {
  if (workspace === "organization" || workspace === "manager") {
    return true;
  }
  return (
    workspace === "member" &&
    Boolean(membershipId) &&
    uploaderId === membershipId
  );
}
