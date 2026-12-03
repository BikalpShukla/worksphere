export function canReadAuditLogs(workspace: string): boolean {
  return workspace === "organization" || workspace === "auditor";
}
