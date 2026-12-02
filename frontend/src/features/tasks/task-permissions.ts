import type { Task } from "@/types/business.types";
export function canManageTasks(workspace: string): boolean {
  return workspace === "organization" || workspace === "manager";
}
export function canMoveTask(
  workspace: string,
  task: Pick<Task, "assigneeMembershipId">,
  membershipId?: string | null
): boolean {
  if (canManageTasks(workspace)) {
    return true;
  }
  return (
    workspace === "member" &&
    Boolean(membershipId) &&
    task.assigneeMembershipId === membershipId
  );
}
