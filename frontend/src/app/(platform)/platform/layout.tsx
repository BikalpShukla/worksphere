import type { ReactNode } from "react";

import RoleLayout from "@/components/layout/RoleLayout";
import AuthGuard from "@/features/auth/AuthGuard";
import SessionControls from "@/features/auth/SessionControls";

export default function PlatformLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthGuard platformOnly>
      <RoleLayout
        role="Platform Administrator"
        sessionControls={<SessionControls />}
      >
        {children}
      </RoleLayout>
    </AuthGuard>
  );
}