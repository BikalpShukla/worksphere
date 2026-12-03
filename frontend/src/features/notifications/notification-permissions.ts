export function canReadNotifications(workspace: string): boolean {
  return (
    workspace === "organization" ||
    workspace === "manager" ||
    workspace === "member"
  );
}
