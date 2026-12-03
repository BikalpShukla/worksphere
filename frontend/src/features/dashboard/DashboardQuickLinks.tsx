import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SectionCard } from "@/components/dashboard/SectionCard";
interface QuickLink {
  title: string;
  description: string;
  href: string;
}
export function DashboardQuickLinks({
  links,
}: {
  links: QuickLink[];
}) {
  return (
    <SectionCard title="Quick access">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map(link => (
          <Link
            key={link.href}
            href={link.href}
            className="group rounded-xl border border-slate-200 p-4 transition-colors hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold text-slate-800">
                {link.title}
              </h3>
              <ArrowUpRight
                size={18}
                aria-hidden="true"
                className="text-slate-400 group-hover:text-indigo-600"
              />
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              {link.description}
            </p>
          </Link>
        ))}
      </div>
    </SectionCard>
  );
}
