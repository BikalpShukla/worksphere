"use client";
import { useState } from "react";
import type { FormEvent } from "react";
import { useAuditLogs } from "@/hooks/useAuditLogs";
import {
  auditFiltersSchema,
  type AuditFilters,
} from "@/types/business.types";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { EmptyState } from "@/components/feedback/EmptyState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
import { AuditLogTable } from "./AuditLogTable";
import { canReadAuditLogs } from "./audit-permissions";
interface AuditLogsPanelProps {
  organizationId: string;
  workspace: string;
}
const initialFilters: AuditFilters = {
  page: 1,
  limit: 20,
};
function AuditContent({
  organizationId,
}: {
  organizationId: string;
}) {
  const [action, setAction] = useState("");
  const [outcome, setOutcome] = useState("");
  const [actorUserId, setActorUserId] = useState("");
  const [validationError, setValidationError] = useState("");
  const [filters, setFilters] =
    useState<AuditFilters>(initialFilters);
  const query = useAuditLogs(organizationId, filters);
  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = auditFiltersSchema.safeParse({
      page: 1,
      limit: 20,
      action: action.trim() || undefined,
      outcome: outcome || undefined,
      actorUserId: actorUserId.trim() || undefined,
    });
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ??
          "Invalid audit filters"
      );
      return;
    }
    setValidationError("");
    setFilters(parsed.data);
  }
  function resetFilters() {
    setAction("");
    setOutcome("");
    setActorUserId("");
    setValidationError("");
    setFilters(initialFilters);
  }
  const pagination = query.data?.pagination;
  const page = filters.page ?? 1;
  return (
    <SectionCard
      title="Audit trail"
      description="Read-only security and operational events for this organization."
      actions={
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? "Refreshing..." : "Refresh logs"}
        </button>
      }
    >
      <div className="space-y-5">
        <form
          onSubmit={applyFilters}
          className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="grid gap-4 md:grid-cols-3">
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-slate-700">
                Action
              </span>
              <input
                className={fieldClass}
                value={action}
                maxLength={100}
                placeholder="Filter by action"
                onChange={event => setAction(event.target.value)}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-slate-700">
                Outcome
              </span>
              <select
                className={fieldClass}
                value={outcome}
                onChange={event => setOutcome(event.target.value)}
              >
                <option value="">All outcomes</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILURE">Failure</option>
                <option value="DENIED">Denied</option>
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-slate-700">
                Actor user ID
              </span>
              <input
                className={fieldClass}
                value={actorUserId}
                maxLength={36}
                placeholder="User UUID"
                onChange={event => setActorUserId(event.target.value)}
              />
            </label>
          </div>
          {validationError && (
            <p role="alert" className="text-sm text-red-600">
              {validationError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className={primaryButtonClass}
            >
              Apply filters
            </button>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={resetFilters}
            >
              Reset filters
            </button>
          </div>
        </form>
        {query.isPending ? (
          <LoadingState />
        ) : query.isError || !query.data ? (
          <ErrorState
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <p className="text-sm text-slate-500">
              {query.data.pagination.total.toLocaleString()} matching events
            </p>
            {query.data.items.length === 0 ? (
              <EmptyState
                title="No audit events"
                description="No records match the selected filters."
              />
            ) : (
              <AuditLogTable events={query.data.items} />
            )}
            {pagination && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-sm text-slate-500">
                  Page {page} of {Math.max(1, pagination.totalPages)}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    disabled={page <= 1 || query.isFetching}
                    onClick={() =>
                      setFilters(current => ({
                        ...current,
                        page: Math.max(1, page - 1),
                      }))
                    }
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    disabled={
                      page >= pagination.totalPages ||
                      page >= 10000 ||
                      query.isFetching
                    }
                    onClick={() =>
                      setFilters(current => ({
                        ...current,
                        page: page + 1,
                      }))
                    }
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </SectionCard>
  );
}
export function AuditLogsPanel({
  organizationId,
  workspace,
}: AuditLogsPanelProps) {
  if (!canReadAuditLogs(workspace)) {
    return (
      <ErrorState
        title="Access denied"
        message="You do not have permission to view audit logs."
      />
    );
  }
  return (
    <AuditContent
      key={organizationId}
      organizationId={organizationId}
    />
  );
}
