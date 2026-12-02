import Link from "next/link";

import type { ReactNode } from "react";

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

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b bg-white px-6 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <Link
            href={dashboardPath}
            className="text-xl font-bold"
          >
            WorkSphere
          </Link>

          <span className="text-sm font-medium text-gray-600">
            {role}
          </span>

          {sessionControls}
        </div>
      </header>

      <nav
        aria-label="Main navigation"
        className="border-b bg-white px-6 py-3"
      >
        <div className="mx-auto max-w-7xl">
          <Link
            href={dashboardPath}
            className="rounded-md px-3 py-2 text-sm font-medium hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Dashboard
          </Link>
        </div>
      </nav>

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl p-6"
      >
        {children}
      </main>
    </div>
  );
}