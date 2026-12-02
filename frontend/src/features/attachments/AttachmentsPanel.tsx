"use client";
import { useState, useRef, type FormEvent } from "react";
import { Paperclip, Download, Trash2 } from "lucide-react";
import {
  useAttachments,
  useUploadAttachment,
  useDeleteAttachment,
  useDownloadAttachment,
} from "@/hooks/useAttachments";
import { useMemberships } from "@/hooks/useMemberships";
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
import {
  attachmentTypes,
  validateAttachment,
  canUploadAttachment,
  canDeleteAttachment,
} from "./attachment-utils";
export function AttachmentsPanel({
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
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const attachments = useAttachments(
    organizationId, projectId, taskId,
    { page, limit: 20 }
  );
  const upload = useUploadAttachment(
    organizationId, projectId, taskId
  );
  const remove = useDeleteAttachment(
    organizationId, projectId, taskId
  );
  const download = useDownloadAttachment(
    organizationId, projectId, taskId
  );
  const memberships = useMemberships();
  const membership = memberships.data?.find(
    item => item.organizationId === organizationId
  );
  const canUpload = canUploadAttachment(workspace);
  const pending =
    upload.isPending || remove.isPending || Boolean(downloading);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !canUpload || pending) return;
    setError("");
    try {
      validateAttachment(file);
      await upload.mutateAsync(file);
      setFile(null);
      setPage(1);
      if (inputRef.current) inputRef.current.value = "";
      upload.reset();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  async function downloadFile(id: string) {
    if (pending) return;
    setError("");
    setDownloading(id);
    try {
      await download(id);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setDownloading(null);
    }
  }
  async function deleteFile(
    id: string,
    uploaderId: string,
    name: string
  ) {
    if (
      pending ||
      !canDeleteAttachment(
        workspace, uploaderId, membership?.membershipId
      )
    ) return;
    if (!window.confirm(`Delete "${name}"?`)) return;
    setError("");
    try {
      await remove.mutateAsync(id);
      if (attachments.data?.items.length === 1 && page > 1) {
        setPage(value => value - 1);
      }
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  return (
    <SectionCard
      title="Attachments"
      description="Manage supporting documents and task files."
    >
      <div className="space-y-4">
        {error && <ErrorState message={error} />}
        {canUpload && (
          <form onSubmit={submit} className="space-y-3">
            <label
              htmlFor={`attachment-${taskId}`}
              className="text-sm font-medium text-slate-700"
            >
              Select a file
            </label>
            <input
              ref={inputRef}
              id={`attachment-${taskId}`}
              type="file"
              accept={attachmentTypes.join(",")}
              className={fieldClass}
              disabled={pending}
              onChange={event => {
                setError("");
                const selected = event.target.files?.[0] ?? null;
                try {
                  if (selected) validateAttachment(selected);
                  setFile(selected);
                } catch (cause) {
                  setFile(null);
                  event.target.value = "";
                  setError(errorMessage(cause));
                }
              }}
            />
            <p className="text-xs text-slate-500">
              PDF, JPEG, PNG, WEBP, TXT and CSV. Maximum 10 MB.
            </p>
            <button
              type="submit"
              className={primaryButtonClass}
              disabled={!file || pending}
            >
              {upload.isPending ? "Uploading..." : "Upload file"}
            </button>
          </form>
        )}
        {attachments.isPending && <LoadingState rows={3} />}
        {attachments.isError && (
          <ErrorState
            message={errorMessage(attachments.error)}
            onRetry={() => void attachments.refetch()}
          />
        )}
        {attachments.data && (
          <>
            {attachments.data.items.length === 0 ? (
              <EmptyState
                title="No attachments"
                description="Uploaded task files will appear here."
                icon={<Paperclip size={24} />}
              />
            ) : (
              <div className="space-y-2">
                {attachments.data.items.map(item => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3"
                  >
                    <Paperclip
                      size={20}
                      className="shrink-0 text-indigo-600"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="break-all text-sm font-medium text-slate-800">
                        {item.fileName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {(item.fileSize / 1024).toFixed(1)} KB
                        {" | "}
                        {new Date(item.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Download ${item.fileName}`}
                      className={secondaryButtonClass}
                      disabled={pending}
                      onClick={() => void downloadFile(item.id)}
                    >
                      <Download size={16} aria-hidden="true" />
                    </button>
                    {canDeleteAttachment(
                      workspace,
                      item.uploadedByMembershipId,
                      membership?.membershipId
                    ) && (
                      <button
                        type="button"
                        aria-label={`Delete ${item.fileName}`}
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        disabled={pending}
                        onClick={() => void deleteFile(
                          item.id,
                          item.uploadedByMembershipId,
                          item.fileName
                        )}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={page <= 1 || pending}
                onClick={() => setPage(value => value - 1)}
              >
                Previous
              </button>
              <span className="text-xs text-slate-500">
                Page {page} of {Math.max(1, attachments.data.pagination.totalPages)}
              </span>
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={page >= attachments.data.pagination.totalPages || pending}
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
