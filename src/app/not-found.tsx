import Link from "next/link";

export default function NotFound() {
  return <main id="main" className="shell content-page prose"><h1>Page unavailable</h1><p>This page may have moved.</p><Link className="button primary" href="/booth/">Open photo booth</Link></main>;
}
