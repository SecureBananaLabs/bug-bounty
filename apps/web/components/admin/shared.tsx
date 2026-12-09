"use client";

import { ReactNode, useEffect, useId, useRef } from "react";
import type { ApiError, Page } from "../../lib/adminApi";

export function SectionStatus({
  loading,
  error,
  empty,
  emptyText,
  onRetry,
  children
}: {
  loading: boolean;
  error: ApiError | null;
  empty: boolean;
  emptyText: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <p role="status" aria-live="polite">
        Loading…
      </p>
    );
  }
  if (error) {
    return (
      <div role="alert">
        <p>Error: {error.message}</p>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  if (empty) return <p>{emptyText}</p>;
  return <>{children}</>;
}

export function Pagination({ page, label, onChange }: { page: Page<unknown> | null; label: string; onChange: (page: number) => void }) {
  if (!page || page.totalPages <= 1) return null;
  return (
    <nav aria-label={`${label} pagination`} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
      <button type="button" onClick={() => onChange(page.page - 1)} disabled={page.page <= 1} aria-label="Previous page">
        Previous
      </button>
      <span aria-live="polite">
        Page {page.page} of {page.totalPages} ({page.total} total)
      </span>
      <button type="button" onClick={() => onChange(page.page + 1)} disabled={page.page >= page.totalPages} aria-label="Next page">
        Next
      </button>
    </nav>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-message`}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="card"
      style={{ color: "inherit" }}
    >
      <h3 id={`${id}-title`}>{title}</h3>
      <p id={`${id}-message`}>{message}</p>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" onClick={onConfirm} autoFocus>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

export function formatDate(value: string) {
  return new Date(value).toLocaleString();
}
