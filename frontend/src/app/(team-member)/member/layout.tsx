import type { ReactNode } from "react";

import RoleLayout from "@/components/layout/RoleLayout";
import AuthGuard from "@/features/auth/AuthGuard";
import SessionControls from "@/features/auth/SessionControls";

export default function TeamMemberLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthGuard requiredRole="TEAM_MEMBER">
      <RoleLayout
        role="Team Member"
        sessionControls={<SessionControls />}
      >
        {children}
      </RoleLayout>
    </AuthGuard>
  );
}