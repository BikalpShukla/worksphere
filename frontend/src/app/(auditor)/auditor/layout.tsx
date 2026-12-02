import type { ReactNode } from "react";

import RoleLayout from "@/components/layout/RoleLayout";
import AuthGuard from "@/features/auth/AuthGuard";
import SessionControls from "@/features/auth/SessionControls";

export default function AuditorLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthGuard requiredRole="AUDITOR">
      <RoleLayout
        role="Auditor"
        sessionControls={<SessionControls />}
      >
        {children}
      </RoleLayout>
    </AuthGuard>
  );
}