"use client";
import { useAppSelector } from "@/store/hooks";
import { NotificationIndicator } from "./NotificationIndicator";
import { canReadNotifications } from "./notification-permissions";
export function WorkspaceNotificationIndicator({
  workspace,
}: {
  workspace: string;
}) {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId || !canReadNotifications(workspace)) {
    return null;
  }
  return (
    <NotificationIndicator
      organizationId={organizationId}
      workspace={workspace}
    />
  );
}
