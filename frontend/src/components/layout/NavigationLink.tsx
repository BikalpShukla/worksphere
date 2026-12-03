"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
interface NavigationLinkProps {
  href: string;
  children: ReactNode;
}
export function NavigationLink({
  href,
  children,
}: NavigationLinkProps) {
  const pathname = usePathname();
  const active =
    pathname === href ||
    pathname?.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex shrink-0 items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-400 ${
        active
          ? "bg-linear-to-r from-violet-700 to-indigo-600 text-white shadow-md shadow-violet-950/20"
          : "text-[var(--ws-sidebar-text)] hover:bg-white/8 hover:text-white"
      }`}
    >
      {children}
    </Link>
  );
}
