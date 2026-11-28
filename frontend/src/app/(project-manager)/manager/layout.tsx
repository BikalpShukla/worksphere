import type { ReactNode } from "react";
import RoleLayout from "@/components/layout/RoleLayout";

export default function ProjectManagerLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <RoleLayout role="Project Manager">
      {children}
    </RoleLayout>
  );
}