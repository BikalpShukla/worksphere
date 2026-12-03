"use client";
import { useAppSelector } from "@/store/hooks";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { AuditLogsPanel } from "./AuditLogsPanel";
export function AuditLogsPage({
  workspace,
}: {
  workspace: string;
}) {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Select an organization to review audit records."
      />
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security and compliance"
        title="Audit logs"
        description="Review recorded actions, access decisions and operational history."
      />
      <AuditLogsPanel
        organizationId={organizationId}
        workspace={workspace}
      />
    </div>
  );
}
