import type { ReactNode } from "react";
import RoleLayout from "@/components/layout/RoleLayout";

export default function TeamMemberLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <RoleLayout role="Team Member">
      {children}
    </RoleLayout>
  );
}