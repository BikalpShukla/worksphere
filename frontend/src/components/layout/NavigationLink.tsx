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
      className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-400 ${
        active
          ? "bg-indigo-600 text-white shadow-md shadow-indigo-950/20"
          : "text-slate-300 hover:bg-white/10 hover:text-white"
      }`}
    >
      {children}
    </Link>
  );
}
