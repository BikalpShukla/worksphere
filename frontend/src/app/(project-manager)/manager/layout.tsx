import type { ReactNode } from "react";

import RoleLayout from "@/components/layout/RoleLayout";
import AuthGuard from "@/features/auth/AuthGuard";
import SessionControls from "@/features/auth/SessionControls";

export default function ProjectManagerLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthGuard requiredRole="PROJECT_MANAGER">
      <RoleLayout
        role="Project Manager"
        sessionControls={<SessionControls />}
      >
        {children}
      </RoleLayout>
    </AuthGuard>
  );
}