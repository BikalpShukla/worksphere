export function canReadAnalytics(workspace: string): boolean {
  return (
    workspace === "organization" ||
    workspace === "manager" ||
    workspace === "auditor"
  );
}
