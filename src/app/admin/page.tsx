import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE_NAME } from "@/contracts/admin";
import { getAdminIdentity } from "@/lib/server/admin/auth";
import { AdminLoginForm } from "@/components/admin/login-form";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const cookieStore = await cookies();
  const admin = await getAdminIdentity(cookieStore.get(ADMIN_COOKIE_NAME)?.value);
  if (admin) redirect("/admin/orders");

  return (
    <main id="main" className="container-shell py-14 sm:py-20">
      <div className="mx-auto max-w-md border border-ink/15 bg-white/40 p-7 sm:p-10">
        <p className="eyebrow text-clay">Form & Field / Administration</p>
        <h1 className="display-font mt-5 text-4xl">Welcome back.</h1>
        <p className="mt-4 text-sm leading-7 muted">Sign in to view orders and manage their completion.</p>
        <AdminLoginForm />
      </div>
      <div className="mt-7 text-center"><Link href="/" className="text-xs underline underline-offset-4">← Back to the storefront</Link></div>
    </main>
  );
}
