export default function AuditorDashboardPage() {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          Auditor Dashboard
        </h1>

        <p className="mt-2 text-sm text-gray-600">
          Review organization activity, audit records
          and project information.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          "Audit Logs",
          "Project Activity",
          "Organization Reports",
        ].map((title) => (
          <article
            key={title}
            className="rounded-lg border bg-white p-5 shadow-sm"
          >
            <h2 className="font-semibold">
              {title}
            </h2>

            <p className="mt-2 text-sm text-gray-500">
              Data integration pending.
            </p>
          </article>
        ))}
      </div>

      <p className="text-sm text-gray-600">
        Auditor access is read-only.
      </p>
    </section>
  );
}