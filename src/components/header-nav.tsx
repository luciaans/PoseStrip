"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

export function HeaderNav() {
  const pathname = usePathname() ?? "/";
  const active = pathname.startsWith("/frames") ? "frames" : "booth";
  const framesRef = useRef<HTMLAnchorElement>(null);
  const boothRef = useRef<HTMLAnchorElement>(null);
  const [pos, setPos] = useState({ left: 0, width: 0, ready: false });

  useLayoutEffect(() => {
    function measure() {
      const target = active === "frames" ? framesRef.current : boothRef.current;
      if (!target) return;
      setPos({ left: target.offsetLeft, width: target.offsetWidth, ready: true });
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active]);

  return (
    <nav className="header-nav" aria-label="Main navigation">
      <span
        className="nav-slider"
        aria-hidden
        style={{
          transform: `translateX(${pos.left}px)`,
          width: `${pos.width}px`,
          opacity: pos.ready ? 1 : 0,
        }}
      />
      <Link
        ref={framesRef}
        prefetch={false}
        href="/frames/"
        className="nav-link"
        data-active={active === "frames"}
        data-measured={pos.ready}
        aria-current={pathname.startsWith("/frames") ? "page" : undefined}
      >
        Frames
      </Link>
      <Link
        ref={boothRef}
        prefetch={false}
        href="/booth/"
        className="nav-link"
        data-active={active === "booth"}
        data-measured={pos.ready}
        aria-current={pathname.startsWith("/booth") ? "page" : undefined}
      >
        Open booth
      </Link>
    </nav>
  );
}
