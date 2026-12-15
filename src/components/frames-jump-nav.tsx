"use client";

import { useEffect, useRef, useState } from "react";

type JumpItem = { href: string; label: string };

export function FramesJumpNav({ jumps }: { jumps: readonly JumpItem[] }) {
  const ids = jumps.map((item) => item.href.replace(/^#/, ""));
  const [activeId, setActiveId] = useState(ids[0] ?? "");
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const sections = ids
      .map((id) => {
        const heading = document.getElementById(id);
        const section = heading?.closest("section");
        return section ? { id, section } : null;
      })
      .filter((entry): entry is { id: string; section: HTMLElement } => entry !== null);

    if (sections.length === 0) return;

    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const match = sections.find((item) => item.section === entry.target);
          if (!match) continue;
          if (entry.isIntersecting) visible.add(match.id);
          else visible.delete(match.id);
        }
        const topmost = sections.find((item) => visible.has(item.id));
        if (topmost) setActiveId(topmost.id);
      },
      { rootMargin: "-140px 0px -55% 0px", threshold: 0 },
    );

    for (const { section } of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [ids]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || nav.scrollWidth <= nav.clientWidth) return;
    const activeLink = nav.querySelector<HTMLAnchorElement>(`a[data-active="true"]`);
    activeLink?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeId]);

  return (
    <nav ref={navRef} className="frames-jump" aria-label="Frame collections">
      {jumps.map(({ href, label }) => {
        const id = href.replace(/^#/, "");
        const isActive = activeId === id;
        return (
          <a
            key={href}
            href={href}
            data-active={isActive ? "true" : undefined}
            aria-current={isActive ? "location" : undefined}
            onClick={() => setActiveId(id)}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}
