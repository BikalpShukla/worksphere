"use client";
import {
  useProjectRealtime,
} from "@/hooks/useProjectRealtime";
interface ProjectRealtimeStatusProps {
  organizationId: string;
  projectId: string;
}
const statusConfig = {
  idle: {
    label: "Offline",
    color: "bg-gray-400",
  },
  connecting: {
    label: "Connecting",
    color: "bg-yellow-500",
  },
  connected: {
    label: "Live updates",
    color: "bg-green-500",
  },
  disconnected: {
    label: "Disconnected",
    color: "bg-gray-400",
  },
  error: {
    label: "Connection unavailable",
    color: "bg-red-500",
  },
} as const;
export default function ProjectRealtimeStatus({
  organizationId,
  projectId,
}: ProjectRealtimeStatusProps) {
  const status = useProjectRealtime(
    organizationId,
    projectId
  );
  const config = statusConfig[status];
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${config.color}`}
      />
      {config.label}
    </span>
  );
}
