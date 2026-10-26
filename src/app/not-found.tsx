import Link from "next/link";

export default function NotFound() {
  return <main id="main" className="container-shell py-24"><p className="eyebrow text-clay">Not quite here</p><h1 className="display-font mt-5 text-4xl">We couldn’t find that.</h1><p className="mt-5 max-w-lg text-sm leading-7 muted">This page may be unavailable. Order confirmations also require the same browser cookie used at checkout.</p><Link href="/" className="button-primary mt-8">Explore the collection</Link></main>;
}
