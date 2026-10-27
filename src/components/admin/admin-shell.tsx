import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminIdentityDto } from "@/contracts/admin";
import { AdminLogoutButton } from "./logout-button";

export function AdminShell({ admin, children }: { admin: AdminIdentityDto; children: ReactNode }) {
  return (
    <main id="main" className="container-shell py-8 sm:py-12">
      <div className="mb-10 flex flex-wrap items-center justify-between gap-5 border-b border-ink/15 pb-6">
        <div><Link href="/admin/orders" className="eyebrow text-clay">Administration / Orders</Link><p className="mt-2 text-xs muted">Signed in as <span className="font-medium text-ink">{admin.username}</span></p></div>
        <AdminLogoutButton />
      </div>
      {children}
    </main>
  );
}
