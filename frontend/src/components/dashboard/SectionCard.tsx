import type { ReactNode } from "react";
interface SectionCardProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}
export function SectionCard({
  title,
  description,
  actions,
  children,
  className = "",
}: SectionCardProps) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5 shadow-[var(--ws-shadow-sm)] sm:p-6 ${className}`}
    >
      {(title || description || actions) && (
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            {title && (
              <h2 className="text-lg font-semibold tracking-tight text-[var(--ws-text)]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-1 text-sm leading-relaxed text-[var(--ws-text-secondary)]">
                {description}
              </p>
            )}
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2">
              {actions}
            </div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
