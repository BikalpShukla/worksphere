import type { ReactNode } from "react";
import RoleLayout from "@/components/layout/RoleLayout";

export default function PlatformLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <RoleLayout role="Platform Administrator">
      {children}
    </RoleLayout>
  );
}