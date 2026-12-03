"use client";
import Link from "next/link";
import { ShieldCheck, ShieldAlert, Lock } from "lucide-react";
import { useAuditLogs } from "@/hooks/useAuditLogs";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { canReadAuditLogs } from "@/features/audit/audit-permissions";
function AuditContent({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: string;
}) {
  const all = useAuditLogs(organizationId, {
    page: 1,
    limit: 1,
  });
  const failures = useAuditLogs(organizationId, {
    page: 1,
    limit: 1,
    outcome: "FAILURE",
  });
  const denied = useAuditLogs(organizationId, {
    page: 1,
    limit: 1,
    outcome: "DENIED",
  });
  function value(query: typeof all): string | number {
    if (query.isPending) return "Loading...";
    if (query.isError) return "Unavailable";
    return query.data?.pagination.total ?? "N/A";
  }
  return (
    <SectionCard
      title="Security and compliance"
      description="Recorded organization audit events across all available dates."
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Audit events"
          value={value(all)}
          icon={<ShieldCheck size={22} />}
          tone="blue"
        />
        <MetricCard
          label="Failed events"
          value={value(failures)}
          icon={<ShieldAlert size={22} />}
          tone="amber"
        />
        <MetricCard
          label="Denied events"
          value={value(denied)}
          icon={<Lock size={22} />}
          tone="amber"
        />
      </div>
      <Link
        href={`/${workspace}/audit-logs`}
        className="mt-4 inline-block text-sm font-semibold text-indigo-600 hover:underline"
      >
        Review audit logs
      </Link>
    </SectionCard>
  );
}
export function AuditSummary({
  organizationId,
  workspace,
}: {
  organizationId: string;
  workspace: string;
}) {
  if (!canReadAuditLogs(workspace)) {
    return null;
  }
  return (
    <AuditContent
      organizationId={organizationId}
      workspace={workspace}
    />
  );
}
