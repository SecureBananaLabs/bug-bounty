"use client";

import { useState } from "react";
import { Page, adminRequest, toQuery, useAdminQuery } from "../../lib/adminApi";
import { ConfirmDialog, Pagination, SectionStatus, formatDate } from "./shared";

type DisputeSummary = {
  id: string;
  jobId: string;
  clientId: string;
  freelancerId: string;
  status: "open" | "under_review" | "resolved";
  escalated: boolean;
  ruling: string | null;
  createdAt: string;
};

type Dispute = DisputeSummary & {
  thread: { authorId: string; message: string; at: string }[];
  evidence: { name: string; url: string }[];
  transaction: { id: string; amount: number; currency: string; status: string };
};

type Ruling = "favor_client" | "favor_freelancer" | "refund" | "escalate";

const RULING_LABELS: Record<Ruling, string> = {
  favor_client: "Rule for client",
  favor_freelancer: "Rule for freelancer",
  refund: "Refund client",
  escalate: "Escalate to senior admin"
};

export function DisputeQueue() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pendingRuling, setPendingRuling] = useState<Ruling | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const disputes = useAdminQuery<Page<DisputeSummary>>(`/disputes${toQuery({ status, page, pageSize: 10 })}`);
  const detail = useAdminQuery<Dispute>(selectedId ? `/disputes/${selectedId}` : null);

  async function applyRuling() {
    if (!selectedId || !pendingRuling) return;
    setActionError(null);
    try {
      await adminRequest(`/disputes/${selectedId}/ruling`, {
        method: "POST",
        body: { ruling: pendingRuling, note: note.trim() || undefined }
      });
      setNote("");
      disputes.reload();
      detail.reload();
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setPendingRuling(null);
    }
  }

  return (
    <section className="card" aria-labelledby="admin-disputes-heading">
      <h3 id="admin-disputes-heading">Dispute Resolution</h3>
      <label>
        Status{" "}
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All</option>
          <option value="open">Open</option>
          <option value="under_review">Under review</option>
          <option value="resolved">Resolved</option>
        </select>
      </label>
      {actionError && <p role="alert">Error: {actionError}</p>}
      <SectionStatus
        loading={disputes.loading}
        error={disputes.error}
        empty={!disputes.data?.items.length}
        emptyText="No disputes found."
        onRetry={disputes.reload}
      >
        <table className="admin-table">
          <caption className="sr-only">Disputes</caption>
          <thead>
            <tr>
              <th scope="col">Dispute</th>
              <th scope="col">Parties</th>
              <th scope="col">Status</th>
              <th scope="col">Opened</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {disputes.data?.items.map((dispute) => (
              <tr key={dispute.id}>
                <td>
                  {dispute.id} ({dispute.jobId})
                </td>
                <td>
                  Client {dispute.clientId} vs freelancer {dispute.freelancerId}
                </td>
                <td>
                  {dispute.status}
                  {dispute.escalated ? " (escalated)" : ""}
                </td>
                <td>{formatDate(dispute.createdAt)}</td>
                <td>
                  <button type="button" onClick={() => setSelectedId(dispute.id)} aria-label={`View dispute ${dispute.id}`}>
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={disputes.data} label="Disputes" onChange={setPage} />
      </SectionStatus>

      {selectedId && (
        <div className="card" role="region" aria-labelledby="admin-dispute-detail-heading">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <h4 id="admin-dispute-detail-heading">Dispute {selectedId}</h4>
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Close dispute details">
              Close
            </button>
          </div>
          <SectionStatus
            loading={detail.loading}
            error={detail.error}
            empty={!detail.data}
            emptyText="Dispute not found."
            onRetry={detail.reload}
          >
            {detail.data && (
              <>
                <p>
                  Status: {detail.data.status}
                  {detail.data.ruling ? ` — ruling: ${detail.data.ruling}` : ""}
                </p>
                <h5>Transaction</h5>
                <p>
                  {detail.data.transaction.id}: {detail.data.transaction.amount.toLocaleString()} {detail.data.transaction.currency} (
                  {detail.data.transaction.status})
                </p>
                <h5>Thread</h5>
                {detail.data.thread.length ? (
                  <ol>
                    {detail.data.thread.map((entry, index) => (
                      <li key={index}>
                        <strong>{entry.authorId}</strong> ({formatDate(entry.at)}): {entry.message}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No messages.</p>
                )}
                <h5>Evidence</h5>
                {detail.data.evidence.length ? (
                  <ul>
                    {detail.data.evidence.map((file) => (
                      <li key={file.url}>
                        <a href={file.url} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                          {file.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No evidence attached.</p>
                )}
                {detail.data.status !== "resolved" && (
                  <>
                    <label htmlFor="dispute-ruling-note">Ruling note</label>
                    <textarea
                      id="dispute-ruling-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={2}
                      style={{ display: "block", width: "100%" }}
                    />
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                      {(Object.keys(RULING_LABELS) as Ruling[]).map((ruling) => (
                        <button key={ruling} type="button" onClick={() => setPendingRuling(ruling)}>
                          {RULING_LABELS[ruling]}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </SectionStatus>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingRuling)}
        title="Confirm ruling"
        message={pendingRuling ? `${RULING_LABELS[pendingRuling]} on dispute ${selectedId}? Both parties will be notified.` : ""}
        onConfirm={applyRuling}
        onCancel={() => setPendingRuling(null)}
      />
    </section>
  );
}
