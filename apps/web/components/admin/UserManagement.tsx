"use client";

import { useState } from "react";
import { Page, adminRequest, toQuery, useAdminQuery } from "../../lib/adminApi";
import { ConfirmDialog, Pagination, SectionStatus, formatDate } from "./shared";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: "active" | "suspended" | "banned";
  trustScore: number;
  joinedAt: string;
};

type UserDetails = User & {
  activeJobs: { id: string; title: string; status: string }[];
  disputes: { id: string; jobId: string; status: string; ruling: string | null }[];
};

type StatusAction = "suspend" | "reinstate" | "ban";

const ACTIONS_BY_STATUS: Record<User["status"], StatusAction[]> = {
  active: ["suspend", "ban"],
  suspended: ["reinstate", "ban"],
  banned: []
};

export function UserManagement() {
  const [filters, setFilters] = useState({ search: "", role: "", status: "", joinedFrom: "", joinedTo: "" });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ user: User; action: StatusAction } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const users = useAdminQuery<Page<User>>(`/users${toQuery({ ...filters, page, pageSize: 10 })}`);
  const details = useAdminQuery<UserDetails>(selectedId ? `/users/${selectedId}` : null);

  function updateFilter(key: keyof typeof filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  async function applyAction() {
    if (!pending) return;
    setActionError(null);
    try {
      await adminRequest(`/users/${pending.user.id}/status`, { method: "PATCH", body: { action: pending.action } });
      users.reload();
      if (selectedId === pending.user.id) details.reload();
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="card" aria-labelledby="admin-users-heading">
      <h3 id="admin-users-heading">User Management</h3>
      <form role="search" onSubmit={(event) => event.preventDefault()} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label>
          Search <input type="search" value={filters.search} onChange={(e) => updateFilter("search", e.target.value)} />
        </label>
        <label>
          Role{" "}
          <select value={filters.role} onChange={(e) => updateFilter("role", e.target.value)}>
            <option value="">All</option>
            <option value="freelancer">Freelancer</option>
            <option value="client">Client</option>
          </select>
        </label>
        <label>
          Status{" "}
          <select value={filters.status} onChange={(e) => updateFilter("status", e.target.value)}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="banned">Banned</option>
          </select>
        </label>
        <label>
          Joined from <input type="date" value={filters.joinedFrom} onChange={(e) => updateFilter("joinedFrom", e.target.value)} />
        </label>
        <label>
          Joined to <input type="date" value={filters.joinedTo} onChange={(e) => updateFilter("joinedTo", e.target.value)} />
        </label>
      </form>
      {actionError && <p role="alert">Error: {actionError}</p>}
      <SectionStatus
        loading={users.loading}
        error={users.error}
        empty={!users.data?.items.length}
        emptyText="No users match these filters."
        onRetry={users.reload}
      >
        <table className="admin-table">
          <caption className="sr-only">Registered users</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col">Trust</th>
              <th scope="col">Joined</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.data?.items.map((user) => (
              <tr key={user.id}>
                <td>
                  {user.name}
                  <br />
                  <small>{user.email}</small>
                </td>
                <td>{user.role}</td>
                <td>{user.status}</td>
                <td>{user.trustScore}</td>
                <td>{new Date(user.joinedAt).toLocaleDateString()}</td>
                <td style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  <button type="button" onClick={() => setSelectedId(user.id)} aria-label={`View ${user.name}`}>
                    View
                  </button>
                  {ACTIONS_BY_STATUS[user.status].map((action) => (
                    <button
                      key={action}
                      type="button"
                      onClick={() => setPending({ user, action })}
                      aria-label={`${action} ${user.name}`}
                    >
                      {action}
                    </button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={users.data} label="Users" onChange={setPage} />
      </SectionStatus>

      {selectedId && (
        <div className="card" aria-labelledby="admin-user-detail-heading" role="region">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <h4 id="admin-user-detail-heading">User details</h4>
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Close user details">
              Close
            </button>
          </div>
          <SectionStatus
            loading={details.loading}
            error={details.error}
            empty={!details.data}
            emptyText="User not found."
            onRetry={details.reload}
          >
            {details.data && (
              <>
                <p>
                  <strong>{details.data.name}</strong> ({details.data.email}) — {details.data.role}, {details.data.status}, trust{" "}
                  {details.data.trustScore}, joined {formatDate(details.data.joinedAt)}
                </p>
                <h5>Active jobs</h5>
                {details.data.activeJobs.length ? (
                  <ul>
                    {details.data.activeJobs.map((job) => (
                      <li key={job.id}>
                        {job.title} ({job.status})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No active jobs.</p>
                )}
                <h5>Dispute history</h5>
                {details.data.disputes.length ? (
                  <ul>
                    {details.data.disputes.map((dispute) => (
                      <li key={dispute.id}>
                        {dispute.id} on {dispute.jobId}: {dispute.status}
                        {dispute.ruling ? ` (${dispute.ruling})` : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No disputes.</p>
                )}
              </>
            )}
          </SectionStatus>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pending)}
        title="Confirm account action"
        message={pending ? `Are you sure you want to ${pending.action} ${pending.user.name}?` : ""}
        confirmLabel={pending?.action}
        onConfirm={applyAction}
        onCancel={() => setPending(null)}
      />
    </section>
  );
}
