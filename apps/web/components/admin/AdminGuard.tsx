"use client";

import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";
import { getToken, getTokenRole } from "../../lib/adminApi";

export function AdminGuard({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<"checking" | "allowed" | "forbidden">("checking");

  useEffect(() => {
    setStatus(getTokenRole(getToken()) === "admin" ? "allowed" : "forbidden");
  }, []);

  if (status === "checking") {
    return (
      <p role="status" aria-live="polite">
        Checking access…
      </p>
    );
  }

  if (status === "forbidden") {
    return (
      <section className="card" role="alert" aria-labelledby="admin-forbidden-heading">
        <h2 id="admin-forbidden-heading">403 — Access denied</h2>
        <p>You need an administrator account to view this page.</p>
        <Link href="/" style={{ textDecoration: "underline" }}>
          Return home
        </Link>
      </section>
    );
  }

  return <>{children}</>;
}
