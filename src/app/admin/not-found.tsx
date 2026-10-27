import Link from "next/link";

export default function AdminNotFound() {
  return <main id="main" className="container-shell py-20"><p className="eyebrow text-clay">Administration</p><h1 className="display-font mt-4 text-4xl">Order not found.</h1><p className="mt-5 text-sm muted">This order is unavailable. Return to the order list to continue.</p><Link href="/admin/orders" className="button-primary mt-8">Back to orders</Link></main>;
}
