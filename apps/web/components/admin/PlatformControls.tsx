"use client";

import { useState } from "react";
import { adminRequest, useAdminQuery } from "../../lib/adminApi";
import { ConfirmDialog, SectionStatus } from "./shared";

type ControlKey = "registrations" | "jobPostings";
type Controls = Record<ControlKey, boolean>;

const CONTROL_LABELS: Record<ControlKey, string> = {
  registrations: "New user registrations",
  jobPostings: "New job postings"
};

export function PlatformControls() {
  const controls = useAdminQuery<Controls>("/controls");
  const [pending, setPending] = useState<{ key: ControlKey; enabled: boolean } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function applyToggle() {
    if (!pending) return;
    setActionError(null);
    try {
      await adminRequest(`/controls/${pending.key}`, { method: "PATCH", body: { enabled: pending.enabled } });
      controls.reload();
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="card" aria-labelledby="admin-controls-heading">
      <h3 id="admin-controls-heading">Platform Controls</h3>
      {actionError && <p role="alert">Error: {actionError}</p>}
      <SectionStatus
        loading={controls.loading}
        error={controls.error}
        empty={!controls.data}
        emptyText="No controls available."
        onRetry={controls.reload}
      >
        {controls.data &&
          (Object.keys(CONTROL_LABELS) as ControlKey[]).map((key) => (
            <div key={key} style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 8 }}>
              <span id={`control-${key}`}>{CONTROL_LABELS[key]}</span>
              <button
                type="button"
                role="switch"
                aria-checked={controls.data[key]}
                aria-labelledby={`control-${key}`}
                onClick={() => setPending({ key, enabled: !controls.data[key] })}
              >
                {controls.data[key] ? "Enabled" : "Disabled"}
              </button>
            </div>
          ))}
      </SectionStatus>
      <ConfirmDialog
        open={Boolean(pending)}
        title="Confirm platform change"
        message={pending ? `${pending.enabled ? "Enable" : "Disable"} ${CONTROL_LABELS[pending.key].toLowerCase()}? This action is logged.` : ""}
        onConfirm={applyToggle}
        onCancel={() => setPending(null)}
      />
    </section>
  );
}
