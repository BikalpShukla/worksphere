"use client";
import { TeamMembers } from "./TeamMembers";
import { useState, type FormEvent } from "react";
import { Users, Plus, Search, Pencil } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import {
  useTeams,
  useCreateTeam,
  useUpdateTeam,
} from "@/hooks/useTeams";
import {
  createTeamSchema,
  updateTeamSchema,
  type Team,
} from "@/types/business.types";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { StatusBadge } from "@/components/business/StatusBadge";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
function TeamEditor({
  organizationId,
  team,
  onClose,
}: {
  organizationId: string;
  team?: Team;
  onClose: () => void;
}) {
  const [name, setName] = useState(team?.name ?? "");
  const [description, setDescription] = useState(
    team?.description ?? ""
  );
  const [isActive, setIsActive] = useState(team?.isActive ?? true);
  const [error, setError] = useState("");
  const create = useCreateTeam(organizationId);
  const update = useUpdateTeam(organizationId, team?.id ?? "");
  const pending = create.isPending || update.isPending;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      if (team) {
        const input = updateTeamSchema.parse({
          name,
          description: description.trim() || null,
          isActive,
        });
        await update.mutateAsync(input);
      } else {
        const input = createTeamSchema.parse({
          name,
          description: description.trim() || undefined,
        });
        await create.mutateAsync(input);
      }
      onClose();
    } catch (error) {
      setError(errorMessage(error));
    }
  }
  return (
    <SectionCard
      title={team ? "Edit team" : "Create a team"}
      description="Organize members into collaborative teams."
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-2 text-sm font-medium">
          <span>Team name</span>
          <input
            className={fieldClass}
            value={name}
            onChange={event => setName(event.target.value)}
            required
            minLength={2}
            maxLength={150}
          />
        </label>
        <label className="block space-y-2 text-sm font-medium">
          <span>Description</span>
          <textarea
            className={fieldClass}
            value={description}
            onChange={event => setDescription(event.target.value)}
            rows={3}
            maxLength={5000}
          />
        </label>
        {team && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={event => setIsActive(event.target.checked)}
            />
            Active team
          </label>
        )}
        {error && <ErrorState message={error} />}
        <div className="flex gap-3">
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={pending}
          >
            {pending ? "Saving..." : "Save team"}
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </button>
        </div>
      </form>
    </SectionCard>
  );
}
function TeamsContent({ organizationId }: { organizationId: string }) {
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<Team | "create" | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const teams = useTeams(organizationId);
  const items = teams.data ?? [];
  const filtered = items.filter(team =>
    `${team.name} ${team.description ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="People and collaboration"
        title="Teams"
        description="Build teams and manage workspace collaboration."
        actions={
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => setEditor("create")}
            disabled={editor !== null}
          >
            <Plus size={18} aria-hidden="true" />
            Create team
          </button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Loaded teams"
          value={teams.isSuccess ? items.length : "--"}
          icon={<Users size={21} />}
        />
        <MetricCard
          label="Active teams"
          value={teams.isSuccess
            ? items.filter(team => team.isActive).length
            : "--"}
          tone="emerald"
        />
        <MetricCard
          label="Inactive teams"
          value={teams.isSuccess
            ? items.filter(team => !team.isActive).length
            : "--"}
          tone="amber"
        />
      </div>
      {selectedTeamId && (
        <TeamMembers
          key={selectedTeamId}
          organizationId={organizationId}
          teamId={selectedTeamId}
          onClose={() => setSelectedTeamId(null)}
        />
      )}
      {editor && (
        <TeamEditor
          key={editor === "create" ? "create" : editor.id}
          organizationId={organizationId}
          team={editor === "create" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
      <SectionCard
        title="All teams"
        actions={
          <div className="relative">
            <Search
              size={16}
              aria-hidden="true"
              className="absolute left-3 top-3.5 text-slate-400"
            />
            <input
              aria-label="Search teams"
              placeholder="Search teams..."
              className={`${fieldClass} pl-10`}
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>
        }
      >
        {teams.isPending ? (
          <LoadingState />
        ) : teams.isError ? (
          <ErrorState
            message={errorMessage(teams.error)}
            onRetry={() => void teams.refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={search ? "No matching teams" : "No teams yet"}
            description="Create a team to organize your workspace."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {filtered.map(team => (
              <article
                key={team.id}
                className="rounded-2xl border border-slate-200 p-5 transition hover:border-indigo-200 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Users size={23} aria-hidden="true" />
                  </div>
                  <StatusBadge
                    status={team.isActive ? "ACTIVE" : "INACTIVE"}
                  />
                </div>
                <h3 className="mt-4 break-words font-semibold">
                  {team.name}
                </h3>
                <p className="mt-2 min-h-10 break-words text-sm text-slate-500">
                  {team.description || "No description provided."}
                </p>
                <div className="mt-5 flex flex-wrap gap-4 text-xs text-slate-500">
                  <span>{team._count?.members ?? "--"} members</span>
                  <span>{team._count?.projects ?? "--"} projects</span>
                </div>
                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => setSelectedTeamId(team.id)}
                  >
                    <Users size={14} aria-hidden="true" />
                    Members
                  </button>
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => setEditor(team)}
                    disabled={editor !== null}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    Edit team
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
export function TeamsPage() {
  const organizationId = useAppSelector(
    state => state.organization.selectedOrganizationId
  );
  if (!organizationId) {
    return <ErrorState message="Select an organization first." />;
  }
  return (
    <TeamsContent
      key={organizationId}
      organizationId={organizationId}
    />
  );
}
