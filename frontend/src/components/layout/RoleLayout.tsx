import { canReadAuditLogs } from "@/features/audit/audit-permissions";
import { ShieldCheck } from "lucide-react";
import { canReadNotifications } from "@/features/notifications/notification-permissions";
import { FolderKanban, Bell } from "lucide-react";
import { WorkspaceNotificationIndicator } from "@/features/notifications/WorkspaceNotificationIndicator";
import { NavigationLink } from "./NavigationLink";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  LayoutDashboard,
  Building2,
  Users,
  Mail,
  Layers3,
} from "lucide-react";
type UserRole =
  | "Platform Administrator"
  | "Organization Owner"
  | "Project Manager"
  | "Team Member"
  | "Auditor";
const dashboardPaths: Record<UserRole, string> = {
  "Platform Administrator": "/platform/dashboard",
  "Organization Owner": "/organization/dashboard",
  "Project Manager": "/manager/dashboard",
  "Team Member": "/member/dashboard",
  "Auditor": "/auditor/dashboard",
};
interface RoleLayoutProps {
  role: UserRole;
  children: ReactNode;
  sessionControls?: ReactNode;
}
export default function RoleLayout({
  role,
  children,
  sessionControls,
}: RoleLayoutProps) {
  const dashboardPath = dashboardPaths[role];
  const workspace = dashboardPath.split("/")[1];
  const showNotifications = canReadNotifications(workspace);
  const navigation = [
    {
      label: "Dashboard",
      href: dashboardPath,
      icon: LayoutDashboard,
    },
    ...(role !== "Platform Administrator"
      ? [
          {
            label: "Projects",
            href: dashboardPath.replace("/dashboard", "/projects"),
            icon: FolderKanban,
          },
          ...(showNotifications
            ? [
                {
                  label: "Notifications",
                  href: dashboardPath.replace("/dashboard", "/notifications"),
                  icon: Bell,
                },
              ]
            : []),
        ]
      : []),
    ...(canReadAuditLogs(workspace)
      ? [
          {
            label: "Audit logs",
            href: `/${workspace}/audit-logs`,
            icon: ShieldCheck,
          },
        ]
      : []),
    ...(role === "Organization Owner"
      ? [
          {
            label: "Organization",
            href: "/organization/settings",
            icon: Building2,
          },
          {
            label: "Teams",
            href: "/organization/teams",
            icon: Users,
          },
          {
            label: "Invitations",
            href: "/organization/invitations",
            icon: Mail,
          },
        ]
      : []),
  ];
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="bg-slate-950 text-slate-300 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="border-b border-white/10 px-5 py-6">
          <Link
            href={dashboardPath}
            className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            <span
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20"
            >
              <Layers3 size={23} />
            </span>
            <span className="text-xl font-bold tracking-tight text-white">
              WorkSphere
            </span>
          </Link>
        </div>
        <nav
          aria-label="Main navigation"
          className="flex gap-2 overflow-x-auto px-3 py-4 lg:flex-1 lg:flex-col"
        >
          <p className="hidden px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500 lg:block">
            Workspace
          </p>
          {navigation.map(({ label, href, icon: Icon }) => (
            <NavigationLink key={href} href={href}>
              <Icon size={18} aria-hidden="true" />
              {label}
            </NavigationLink>
          ))}
        </nav>

      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex min-h-18 flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
            <div>
              <p className="text-xs font-medium text-slate-500">
                WorkSphere / Workspace
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {role}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {showNotifications && (
                <WorkspaceNotificationIndicator
                  workspace={workspace}
                />
              )}
              {sessionControls}
            </div>
          </div>
        </header>
        <main
          id="main-content"
          className="mx-auto w-full max-w-[1600px] p-5 sm:p-6 lg:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
