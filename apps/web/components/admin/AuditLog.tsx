"use client";

import { useState } from "react";
import { Page, toQuery, useAdminQuery } from "../../lib/adminApi";
import { Pagination, SectionStatus, formatDate } from "./shared";

type AuditEntry = {
  id: string;
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
};

const ACTION_TYPES = [
  ["", "All"],
  ["user", "User actions"],
  ["listing", "Listing moderation"],
  ["dispute", "Dispute rulings"],
  ["control", "Platform toggles"]
];

export function AuditLog() {
  const [filters, setFilters] = useState({ adminId: "", action: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const log = useAdminQuery<Page<AuditEntry>>(`/audit-log${toQuery({ ...filters, page, pageSize: 10 })}`);

  function updateFilter(key: keyof typeof filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  return (
    <section className="card" aria-labelledby="admin-audit-heading">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 id="admin-audit-heading">Audit Log</h3>
        <button type="button" onClick={log.reload} aria-label="Refresh audit log">
          Refresh
        </button>
      </div>
      <form onSubmit={(event) => event.preventDefault()} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label>
          Admin ID <input value={filters.adminId} onChange={(e) => updateFilter("adminId", e.target.value)} />
        </label>
        <label>
          Action{" "}
          <select value={filters.action} onChange={(e) => updateFilter("action", e.target.value)}>
            {ACTION_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          From <input type="date" value={filters.from} onChange={(e) => updateFilter("from", e.target.value)} />
        </label>
        <label>
          To <input type="date" value={filters.to} onChange={(e) => updateFilter("to", e.target.value)} />
        </label>
      </form>
      <SectionStatus
        loading={log.loading}
        error={log.error}
        empty={!log.data?.items.length}
        emptyText="No audit entries match these filters."
        onRetry={log.reload}
      >
        <table className="admin-table">
          <caption className="sr-only">Admin audit log</caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Admin</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {log.data?.items.map((entry) => (
              <tr key={entry.id}>
                <td>{formatDate(entry.createdAt)}</td>
                <td>{entry.adminId}</td>
                <td>{entry.action}</td>
                <td>
                  {entry.targetType} {entry.targetId}
                </td>
                <td>
                  <code>{JSON.stringify(entry.details)}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={log.data} label="Audit log" onChange={setPage} />
      </SectionStatus>
    </section>
  );
}
