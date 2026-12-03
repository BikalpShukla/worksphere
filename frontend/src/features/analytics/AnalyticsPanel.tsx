"use client";
import { useState } from "react";
import { useProjectAnalytics } from "@/hooks/useProjectAnalytics";
import { useProjectMembers } from "@/hooks/useProjectMembers";
import type { AnalyticsReport } from "@/types/business.types";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  errorMessage,
  secondaryButtonClass,
} from "@/components/business/form-styles";
import { canReadAnalytics } from "./analytics-permissions";
import { parseAnalyticsResults } from "./analytics.schemas";
import { ProjectHealthReport } from "./reports/ProjectHealthReport";
import { WorkloadReport } from "./reports/WorkloadReport";
import { CycleTimeReport } from "./reports/CycleTimeReport";
import { DeliveryReport } from "./reports/DeliveryReport";
const reports: {
  value: AnalyticsReport;
  label: string;
}[] = [
  { value: "project-health", label: "Project health" },
  { value: "workload", label: "Team workload" },
  { value: "cycle-time", label: "Cycle time" },
  { value: "delivery", label: "Delivery performance" },
];
interface AnalyticsPanelProps {
  organizationId: string;
  projectId: string;
  workspace: string;
}
interface ReportProps {
  organizationId: string;
  projectId: string;
  report: AnalyticsReport;
}
function WorkloadContent({
  organizationId,
  projectId,
  data,
}: {
  organizationId: string;
  projectId: string;
  data: ReturnType<typeof parseAnalyticsResults<"workload">>;
}) {
  const members = useProjectMembers(
    organizationId,
    projectId
  );
  const memberNames: Record<string, string> = {};
  if (members.isSuccess) {
    for (const member of members.data) {
      if (member.membership?.user.name) {
        memberNames[member.membershipId] =
          member.membership.user.name;
      }
    }
  }
  return (
    <WorkloadReport
      data={data}
      memberNames={memberNames}
    />
  );
}
function ReportContent({
  organizationId,
  projectId,
  report,
}: ReportProps) {
  const query = useProjectAnalytics(
    organizationId,
    projectId,
    report
  );
  if (query.isPending) {
    return <LoadingState />;
  }
  if (query.isError || !query.data) {
    return (
      <ErrorState
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const response = query.data;
  function renderReport() {
    switch (report) {
      case "project-health":
        return (
          <ProjectHealthReport
            data={parseAnalyticsResults(
              report,
              response.results,
              organizationId,
              projectId
            )}
          />
        );
      case "workload":
        return (
          <WorkloadContent
            organizationId={organizationId}
            projectId={projectId}
            data={parseAnalyticsResults(
              report,
              response.results,
              organizationId,
              projectId
            )}
          />
        );
      case "cycle-time":
        return (
          <CycleTimeReport
            data={parseAnalyticsResults(
              report,
              response.results,
              organizationId,
              projectId
            )}
          />
        );
      case "delivery":
        return (
          <DeliveryReport
            data={parseAnalyticsResults(
              report,
              response.results,
              organizationId,
              projectId
            )}
          />
        );
    }
  }
  let content;
  try {
    content = renderReport();
  } catch {
    return (
      <ErrorState
        message="Invalid analytics response. Please refresh the report."
        onRetry={() => void query.refetch()}
      />
    );
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Generated:{" "}
          <time dateTime={response.generatedAt}>
            {new Date(response.generatedAt).toLocaleString()}
          </time>
        </p>
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? "Refreshing..." : "Refresh report"}
        </button>
      </div>
      {content}
    </div>
  );
}
function AnalyticsContent({
  organizationId,
  projectId,
}: Omit<AnalyticsPanelProps, "workspace">) {
  const [report, setReport] =
    useState<AnalyticsReport>("project-health");
  const [expanded, setExpanded] = useState(false);
  return (
    <SectionCard
      title="Analytics and reporting"
      description="Project performance, workload and delivery insights."
      actions={
        <button
          type="button"
          className={secondaryButtonClass}
          aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? "Hide analytics" : "View analytics"}
        </button>
      }
    >
      {expanded && (
        <div className="space-y-5">
          <div
            role="group"
            aria-label="Analytics reports"
            className="ws-analytics-tabs flex flex-wrap gap-2"
          >
            {reports.map(item => (
              <button
                key={item.value}
                type="button"
                aria-pressed={report === item.value}
                onClick={() => setReport(item.value)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                  report === item.value
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <ReportContent
            key={report}
            organizationId={organizationId}
            projectId={projectId}
            report={report}
          />
        </div>
      )}
    </SectionCard>
  );
}
export function AnalyticsPanel({
  organizationId,
  projectId,
  workspace,
}: AnalyticsPanelProps) {
  if (!canReadAnalytics(workspace)) {
    return null;
  }
  return (
    <AnalyticsContent
      key={`${organizationId}:${projectId}:${workspace}`}
      organizationId={organizationId}
      projectId={projectId}
    />
  );
}
