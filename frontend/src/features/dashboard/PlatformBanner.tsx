import Link from "next/link";
import {
  ShieldCheck,
  ArrowUpRight,
  Layers3,
} from "lucide-react";
export function PlatformBanner() {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#242044] via-[#4338ca] to-[#7c3aed] p-6 text-white shadow-lg sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border border-white/15 bg-white/5"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 right-24 h-64 w-64 rounded-full border border-white/10"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-violet-100">
            <ShieldCheck size={16} aria-hidden="true" />
            Platform administration
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Platform Administrator Dashboard
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-violet-100">
            Monitor backend health, database readiness and access
            your organization workspaces from one place.
          </p>
          <Link
            href="/workspaces"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-3 text-sm font-semibold text-indigo-700 transition-colors hover:bg-violet-50"
          >
            <Layers3 size={17} aria-hidden="true" />
            Manage workspaces
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div
          aria-hidden="true"
          className="hidden h-32 w-32 items-center justify-center rounded-3xl border border-white/20 bg-white/10 lg:flex"
        >
          <ShieldCheck size={64} strokeWidth={1.4} />
        </div>
      </div>
    </section>
  );
}
