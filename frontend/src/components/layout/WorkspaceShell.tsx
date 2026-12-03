"use client";
import { useState, type ReactNode } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

export function WorkspaceShell({
  children,
}: {
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div
      data-sidebar-collapsed={collapsed}
      className="ws-shell min-h-screen bg-[var(--ws-background)] text-[var(--ws-text)]"
    >
      {children}
      <button
        type="button"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        aria-controls="workspace-sidebar"
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        onClick={() => setCollapsed((value) => !value)}
        className="ws-sidebar-toggle fixed z-40 hidden h-8 w-8 items-center justify-center rounded-lg border border-[var(--ws-border)] bg-white text-violet-700 shadow-md transition-colors hover:bg-violet-50 focus-visible:outline-2 focus-visible:outline-violet-600 lg:flex"
      >
        {collapsed ? (
          <PanelLeftOpen size={17} aria-hidden="true" />
        ) : (
          <PanelLeftClose size={17} aria-hidden="true" />
        )}
      </button>

    </div>
  );
}
