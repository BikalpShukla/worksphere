"use client";
import { useAppSelector } from "@/store/hooks";
import { NotificationIndicator } from "./NotificationIndicator";
export function WorkspaceNotificationIndicator({
  workspace,
}: {
  workspace: string;
}) {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId || workspace === "platform") {
    return null;
  }
  return (
    <NotificationIndicator
      organizationId={organizationId}
      workspace={workspace}
    />
  );
}
