"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function HeaderNav() {
  const pathname = usePathname() ?? "/";
  return (
    <nav className="header-nav" aria-label="Main navigation">
      <Link prefetch={false} href="/frames/" className="nav-link" aria-current={pathname.startsWith("/frames") ? "page" : undefined}>Frames</Link>
      <Link prefetch={false} href="/business/" className="nav-link" aria-current={pathname.startsWith("/business") ? "page" : undefined}>Business</Link>
      <Link prefetch={false} href="/booth/" className="nav-link" aria-current={pathname.startsWith("/booth") ? "page" : undefined}>Open booth</Link>
    </nav>
  );
}
