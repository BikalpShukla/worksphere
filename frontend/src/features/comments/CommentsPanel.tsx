"use client";
import { useState, type FormEvent } from "react";
import { MessageSquare } from "lucide-react";
import {
  useComments,
  useCreateComment,
} from "@/hooks/useComments";
import { useProjectMembers } from "@/hooks/useProjectMembers";
import { createCommentSchema } from "@/types/business.types";
import { useOperationKey } from "@/features/tasks/useOperationKey";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
  errorMessage,
} from "@/components/business/form-styles";
export function CommentsPanel({
  organizationId,
  projectId,
  taskId,
  workspace,
}: {
  organizationId: string;
  projectId: string;
  taskId: string;
  workspace: string;
}) {
  const [page, setPage] = useState(1);
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const comments = useComments(
    organizationId,
    projectId,
    taskId,
    { page, limit: 20 }
  );
  const members = useProjectMembers(
    organizationId,
    projectId
  );
  const create = useCreateComment(
    organizationId,
    projectId,
    taskId
  );
  const operation = useOperationKey();
  const canComment = [
    "organization",
    "manager",
    "member",
  ].includes(workspace);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canComment || create.isPending) return;
    setError("");
    try {
      const input = createCommentSchema.parse({
        content,
      });
      await create.mutateAsync({
        input,
        idempotencyKey: operation.getKey(input),
      });
      operation.reset();
      setContent("");
      setPage(1);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  return (
    <SectionCard
      title="Comments"
      description="Discuss progress and collaborate with your team."
    >
      <div className="space-y-5">
        {error && <ErrorState message={error} />}
        {canComment && (
          <form onSubmit={submit} className="space-y-3">
            <label
              htmlFor={`comment-${taskId}`}
              className="text-sm font-medium text-slate-700"
            >
              Add a comment
            </label>
            <textarea
              id={`comment-${taskId}`}
              className={`${fieldClass} min-h-28 resize-y`}
              value={content}
              maxLength={10000}
              required
              disabled={create.isPending}
              placeholder="Share an update or ask a question..."
              onChange={event => setContent(event.target.value)}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {content.length}/10000
              </span>
              <button
                type="submit"
                className={primaryButtonClass}
                disabled={create.isPending || !content.trim()}
              >
                {create.isPending ? "Posting..." : "Post comment"}
              </button>
            </div>
          </form>
        )}
        {comments.isPending && <LoadingState rows={3} />}
        {comments.isError && (
          <ErrorState
            message={errorMessage(comments.error)}
            onRetry={() => void comments.refetch()}
          />
        )}
        {comments.data && (
          <>
            {comments.data.items.length === 0 ? (
              <EmptyState
                title="No comments yet"
                description="Task discussions will appear here."
                icon={<MessageSquare size={24} />}
              />
            ) : (
              <div className="space-y-3">
                {comments.data.items.map(comment => {
                  const author = members.data?.find(
                    member =>
                      member.membershipId === comment.authorMembershipId
                  );
                  return (
                    <article
                      key={comment.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800">
                          {author?.membership?.user.name ??
                            `Member ${comment.authorMembershipId.slice(0, 8)}`}
                        </span>
                        <time
                          dateTime={comment.createdAt}
                          className="text-xs text-slate-500"
                        >
                          {new Date(comment.createdAt).toLocaleString()}
                        </time>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                        {comment.content}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={page <= 1}
                onClick={() => setPage(value => value - 1)}
              >
                Previous
              </button>
              <span className="text-xs text-slate-500">
                Page {page} of {Math.max(1, comments.data.pagination.totalPages)}
              </span>
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={page >= comments.data.pagination.totalPages}
                onClick={() => setPage(value => value + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </SectionCard>
  );
}
