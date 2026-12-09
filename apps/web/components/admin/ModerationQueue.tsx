"use client";

import { useState } from "react";
import { Page, adminRequest, toQuery, useAdminQuery } from "../../lib/adminApi";
import { Pagination, SectionStatus, formatDate } from "./shared";

type Flag = {
  id: string;
  jobId: string;
  jobTitle: string | null;
  postedBy: string | null;
  source: "automated" | "report";
  reason: string;
  status: string;
  createdAt: string;
};

type Decision = "approve" | "reject" | "escalate";

export function ModerationQueue() {
  const [page, setPage] = useState(1);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const queue = useAdminQuery<Page<Flag>>(`/moderation${toQuery({ page, pageSize: 10 })}`);

  async function decide(flag: Flag, decision: Decision) {
    setActionError(null);
    const reason = reasons[flag.id]?.trim();
    if (decision === "reject" && !reason) {
      setActionError("Enter a rejection reason to notify the posting user.");
      return;
    }
    try {
      await adminRequest(`/moderation/${flag.id}/decision`, { method: "POST", body: { decision, reason: reason || undefined } });
      queue.reload();
    } catch (error) {
      setActionError((error as Error).message);
    }
  }

  return (
    <section className="card" aria-labelledby="admin-moderation-heading">
      <h3 id="admin-moderation-heading">Job &amp; Listing Moderation</h3>
      {actionError && <p role="alert">Error: {actionError}</p>}
      <SectionStatus
        loading={queue.loading}
        error={queue.error}
        empty={!queue.data?.items.length}
        emptyText="The moderation queue is empty."
        onRetry={queue.reload}
      >
        <table className="admin-table">
          <caption className="sr-only">Flagged listings</caption>
          <thead>
            <tr>
              <th scope="col">Listing</th>
              <th scope="col">Source</th>
              <th scope="col">Reason</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {queue.data?.items.map((flag) => (
              <tr key={flag.id}>
                <td>
                  {flag.jobTitle ?? flag.jobId}
                  <br />
                  <small>
                    by {flag.postedBy ?? "unknown"} · {formatDate(flag.createdAt)}
                  </small>
                </td>
                <td>{flag.source === "automated" ? "Automated rule" : "User report"}</td>
                <td>{flag.reason}</td>
                <td>{flag.status}</td>
                <td>
                  <label className="sr-only" htmlFor={`reason-${flag.id}`}>
                    Rejection reason for {flag.jobTitle ?? flag.jobId}
                  </label>
                  <input
                    id={`reason-${flag.id}`}
                    placeholder="Reason"
                    value={reasons[flag.id] ?? ""}
                    onChange={(e) => setReasons((current) => ({ ...current, [flag.id]: e.target.value }))}
                  />
                  <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                    <button type="button" onClick={() => decide(flag, "approve")} aria-label={`Approve ${flag.jobTitle}`}>
                      Approve
                    </button>
                    <button type="button" onClick={() => decide(flag, "reject")} aria-label={`Reject ${flag.jobTitle}`}>
                      Reject
                    </button>
                    {flag.status === "pending" && (
                      <button type="button" onClick={() => decide(flag, "escalate")} aria-label={`Escalate ${flag.jobTitle}`}>
                        Escalate
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={queue.data} label="Moderation queue" onChange={setPage} />
      </SectionStatus>
    </section>
  );
}
