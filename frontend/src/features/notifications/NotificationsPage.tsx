"use client";
import { useAppSelector } from "@/store/hooks";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { NotificationsPanel } from "./NotificationsPanel";
export function NotificationsPage() {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Select an organization to view notifications."
      />
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification center"
        description="Manage your project updates and automated alerts."
      />
      <NotificationsPanel
        key={organizationId}
        organizationId={organizationId}
      />
    </div>
  );
}
