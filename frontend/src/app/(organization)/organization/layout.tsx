import type { ReactNode } from "react";

import RoleLayout from "@/components/layout/RoleLayout";
import AuthGuard from "@/features/auth/AuthGuard";
import SessionControls from "@/features/auth/SessionControls";

export default function OrganizationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthGuard requiredRole="ORGANIZATION_OWNER">
      <RoleLayout
        role="Organization Owner"
        sessionControls={<SessionControls />}
      >
        {children}
      </RoleLayout>
    </AuthGuard>
  );
}