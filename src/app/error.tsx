"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main id="main" className="container-shell py-24"><p className="eyebrow text-clay">A small interruption</p><h1 className="display-font mt-5 text-4xl">Something needs a moment.</h1><p className="mt-5 max-w-lg text-sm leading-7 muted">We couldn’t load this page. Your saved cart is still in your browser. Please try again shortly.</p><div className="mt-8 flex flex-wrap gap-4"><button className="button-primary" onClick={reset}>Try again</button><Link href="/" className="button-secondary">Back to the collection</Link></div></main>;
}
