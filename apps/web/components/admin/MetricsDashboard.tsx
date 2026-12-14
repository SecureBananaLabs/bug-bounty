"use client";

import { useAdminQuery } from "../../lib/adminApi";
import { SectionStatus, formatDate } from "./shared";

type Metrics = {
  totalUsers: number;
  activeJobs: number;
  openDisputes: number;
  flaggedListings: number;
  revenue: number;
  trustDistribution: { range: string; count: number }[];
  generatedAt: string;
};

export function MetricsDashboard() {
  const { data, error, loading, reload } = useAdminQuery<Metrics>("/metrics");
  const maxCount = Math.max(1, ...(data?.trustDistribution.map((bucket) => bucket.count) ?? []));

  const cards = data
    ? [
        ["Total users", data.totalUsers.toLocaleString()],
        ["Active jobs", data.activeJobs.toLocaleString()],
        ["Open disputes", data.openDisputes.toLocaleString()],
        ["Flagged listings", data.flaggedListings.toLocaleString()],
        ["Revenue (this month)", `$${data.revenue.toLocaleString()}`]
      ]
    : [];

  return (
    <section className="card" aria-labelledby="admin-metrics-heading">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 id="admin-metrics-heading">Trust &amp; Metrics</h3>
        <button type="button" onClick={reload} disabled={loading} aria-label="Refresh metrics">
          Refresh
        </button>
      </div>
      <SectionStatus loading={loading} error={error} empty={!data} emptyText="No metrics available." onRetry={reload}>
        <div className="grid">
          {cards.map(([label, value]) => (
            <div key={label} className="card">
              <div>{label}</div>
              <strong style={{ fontSize: "1.5rem" }}>{value}</strong>
            </div>
          ))}
        </div>
        <h4 id="trust-chart-heading">Trust score distribution</h4>
        <ul aria-labelledby="trust-chart-heading" style={{ listStyle: "none", padding: 0 }}>
          {data?.trustDistribution.map((bucket) => (
            <li key={bucket.range} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span style={{ width: 64 }}>{bucket.range}</span>
              <span
                aria-hidden="true"
                style={{
                  height: 16,
                  width: `${(bucket.count / maxCount) * 70}%`,
                  minWidth: bucket.count ? 4 : 0,
                  background: "#5b7cfa",
                  borderRadius: 4
                }}
              />
              <span>
                {bucket.count} <span className="sr-only">users</span>
              </span>
            </li>
          ))}
        </ul>
        {data && <small>Updated {formatDate(data.generatedAt)}</small>}
      </SectionStatus>
    </section>
  );
}
