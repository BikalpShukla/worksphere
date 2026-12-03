import Link from "next/link";
import { ArrowUpRight, Layers3 } from "lucide-react";
interface DashboardBannerProps {
  title: string;
  description: string;
  workspace: string;
}
export function DashboardBanner({
  title,
  description,
  workspace,
}: DashboardBannerProps) {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-linear-to-r from-[#4338ca] via-[#6941e8] to-[#7c3aed] p-6 text-white shadow-lg shadow-violet-900/10 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-24 -z-10 h-72 w-72 rounded-full border-[32px] border-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-20 -z-10 h-56 w-56 rounded-full border-[24px] border-white/10"
      />
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-100">
            <Layers3 size={17} aria-hidden="true" />
            Workspace overview
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-violet-100">
            {description}
          </p>
        </div>
        <Link
          href={`/${workspace}/projects`}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-violet-700 shadow-sm transition-colors hover:bg-violet-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          Explore projects
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
