"use client";
import { ShieldCheck, Building2 } from "lucide-react";
import { useMemberships } from "@/hooks/useMemberships";
import { PlatformBanner } from "./PlatformBanner";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { PlatformHealthPanel } from "./PlatformHealthPanel";
import { DashboardQuickLinks } from "./DashboardQuickLinks";
export function PlatformDashboard() {
  const query = useMemberships();
  return (
    <div className="space-y-8">
      <PlatformBanner />
      <div className="grid gap-4 sm:grid-cols-2">
        <MetricCard
          label="Current workspace role"
          value="Administrator"
          description="Platform administrator access"
          icon={<ShieldCheck size={22} />}
          tone="blue"
        />
        <MetricCard
          label="Your organization memberships"
          value={
            query.isPending
              ? "Loading..."
              : query.isError
                ? "Unavailable"
                : query.memberships.length
          }
          description="Personal memberships, not a platform-wide count"
          icon={<Building2 size={22} />}
        />
      </div>
      <DashboardQuickLinks
        links={[
          {
            title: "Workspaces",
            description:
              "Access organization creation and invitation acceptance.",
            href: "/workspaces",
          },
        ]}
      />
      <PlatformHealthPanel />
    </div>
  );
}
