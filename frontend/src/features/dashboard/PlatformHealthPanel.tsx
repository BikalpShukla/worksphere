"use client";
import { useQuery } from "@tanstack/react-query";
import { Server, Database, Clock } from "lucide-react";
import {
  getBackendHealth,
  getBackendReadiness,
} from "@/services/health.service";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { secondaryButtonClass } from "@/components/business/form-styles";
export function PlatformHealthPanel() {
  const health = useQuery({
    queryKey: ["platform-health"],
    queryFn: ({ signal }) => getBackendHealth(signal),
    retry: false,
    refetchInterval: 30000,
    refetchOnWindowFocus: false,
  });
  const readiness = useQuery({
    queryKey: ["platform-readiness"],
    queryFn: ({ signal }) => getBackendReadiness(signal),
    retry: false,
    refetchInterval: 30000,
    refetchOnWindowFocus: false,
  });
  const fetching = health.isFetching || readiness.isFetching;
  const backendStatus = health.isPending
    ? "Checking..."
    : health.isError
      ? "Unavailable"
      : "Healthy";
  const databaseStatus = readiness.isPending
    ? "Checking..."
    : readiness.isError
      ? "Unknown"
      : readiness.data?.status === "ready"
        ? "Healthy"
        : "Unavailable";
  const uptime = health.isError || !health.data
    ? "N/A"
    : `${Math.floor(health.data.uptime / 3600)}h ${Math.floor(
        (health.data.uptime % 3600) / 60
      )}m`;
  return (
    <SectionCard
      title="Platform monitoring"
      description="Backend liveness and database readiness. Refreshes every 30 seconds while active."
      actions={
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={fetching}
          onClick={() => {
            void health.refetch();
            void readiness.refetch();
          }}
        >
          {fetching ? "Checking..." : "Refresh health"}
        </button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Backend status"
          value={backendStatus}
          icon={<Server size={22} />}
          tone={backendStatus === "Healthy" ? "emerald" : "amber"}
        />
        <MetricCard
          label="Database status"
          value={databaseStatus}
          icon={<Database size={22} />}
          tone={databaseStatus === "Healthy" ? "emerald" : "amber"}
        />
        <MetricCard
          label="Backend uptime"
          value={uptime}
          icon={<Clock size={22} />}
          tone="blue"
        />
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Redis, analytics workers and object storage are not
        covered by these health endpoints.
      </p>
    </SectionCard>
  );
}
