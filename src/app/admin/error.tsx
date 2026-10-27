"use client";

import Link from "next/link";

export default function AdminErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main id="main" className="container-shell py-20"><p className="eyebrow text-clay">Administration</p><h1 className="display-font mt-4 text-4xl">This page needs a moment.</h1><p className="mt-5 max-w-lg text-sm leading-7 muted">The administration service could not load this page. No private order details are included in this error. Please try again or return to sign-in.</p><div className="mt-8 flex flex-wrap gap-4"><button type="button" className="button-primary" onClick={reset}>Try again</button><Link href="/admin" className="button-secondary">Return to sign-in</Link></div></main>;
}
