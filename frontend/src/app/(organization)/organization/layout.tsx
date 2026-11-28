import type { ReactNode } from "react";
import RoleLayout from "@/components/layout/RoleLayout";

export default function OrganizationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <RoleLayout role="Organization Owner">
      {children}
    </RoleLayout>
  );
}