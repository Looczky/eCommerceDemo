"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { adminRequest, AdminRequestError } from "./api-client";

export function AdminLogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);

  async function logout() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      await adminRequest<void>("/api/admin/logout", "POST", {});
      router.replace("/admin");
      router.refresh();
    } catch (error) {
      if (error instanceof AdminRequestError && error.status === 401) {
        router.replace("/admin");
        router.refresh();
      } else {
        setMessage("Sign-out could not be confirmed. Please try again before leaving this browser.");
        setBusy(false);
      }
    } finally {
      inFlight.current = false;
    }
  }

  return <div className="text-right"><button type="button" className="button-secondary" onClick={() => void logout()} disabled={busy}>{busy ? "Signing out…" : "Sign out"}</button>{message && <p role="alert" className="mt-3 max-w-xs text-xs leading-5 text-clay">{message}</p>}</div>;
}
