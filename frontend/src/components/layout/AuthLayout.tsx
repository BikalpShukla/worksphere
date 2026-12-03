import { ThemeToggle } from "./ThemeToggle";
import type { ReactNode } from "react";
import {
  Layers3,
  CheckCircle2,
  ShieldCheck,
  FolderKanban,
  BarChart3,
  Users,
} from "lucide-react";
const features = [
  "Projects, tasks and milestones",
  "Role-based secure workspaces",
  "Real-time team collaboration",
  "Analytics and audit logs",
];
export function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-[var(--ws-surface)] lg:grid lg:grid-cols-2">
      <aside className="relative hidden min-h-screen flex-col overflow-hidden bg-[#17152e] p-12 text-white lg:flex xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-0 h-96 w-96 rounded-full bg-indigo-600/40 blur-[100px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-20 h-96 w-96 rounded-full bg-violet-600/40 blur-[100px]"
        />
        <div className="relative flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-indigo-500 to-violet-600 shadow-lg">
            <Layers3 size={26} aria-hidden="true" />
          </span>
          <div>
            <p className="text-2xl font-bold tracking-tight">
              WorkSphere
            </p>
            <p className="text-xs text-violet-200">
              Collaborate. Manage. Deliver.
            </p>
          </div>
        </div>
        <div className="relative my-auto py-12">
          <p className="mb-5 text-xs font-semibold uppercase tracking-widest text-violet-300">
            Your unified workspace
          </p>
          <h2 className="max-w-xl text-4xl font-bold leading-tight tracking-tight xl:text-5xl">
            A unified workflow platform for modern teams.
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-slate-300">
            Bring your projects, people and processes together
            in one secure collaborative workspace.
          </p>
          <ul className="mt-8 space-y-4">
            {features.map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-3 text-sm text-slate-200"
              >
                <CheckCircle2
                  size={20}
                  className="text-violet-400"
                  aria-hidden="true"
                />
                {feature}
              </li>
            ))}
          </ul>
          <div
            aria-hidden="true"
            className="mt-12 grid max-w-lg grid-cols-3 gap-3"
          >
            {[
              { icon: FolderKanban, label: "Manage" },
              { icon: Users, label: "Collaborate" },
              { icon: BarChart3, label: "Analyze" },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm"
              >
                <Icon size={28} className="text-violet-300" />
                <p className="mt-4 text-xs font-medium">
                  {label}
                </p>
              </div>
            ))}
          </div>
        </div>
        <div className="relative flex items-center gap-2 text-xs text-slate-300">
          <ShieldCheck size={16} aria-hidden="true" />
          Secure, role-based collaboration
        </div>
      </aside>
      <div className="ws-auth-content flex min-h-screen items-center justify-center px-5 py-12 sm:px-10">
        {children}
      </div>
    <div className="ws-auth-theme">
  <ThemeToggle />
</div>
</main>
  );
}
