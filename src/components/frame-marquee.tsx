import Link from "next/link";
import type { CSSProperties } from "react";
import { SampleFrame } from "@/components/site";
import type { Frame } from "@/core/frames";

function MarqueeStrips({ items, clone = false }: { items: Frame[]; clone?: boolean }) {
  return (
    <div className={`frame-marquee-set${clone ? " frame-marquee-clone" : ""}`} aria-hidden={clone || undefined}>
      {items.map((frame, index) => (
        <Link
          key={`${clone ? "clone" : "main"}-${frame.id}`}
          prefetch={false}
          tabIndex={clone ? -1 : undefined}
          className="frame-marquee-item"
          href={`/booth/?frame=${frame.id}`}
          aria-label={frame.name}
        >
          <SampleFrame frame={frame} offset={index} />
        </Link>
      ))}
    </div>
  );
}

export function FrameMarquee({ items }: { items: Frame[] }) {
  const rowA = items.filter((_, index) => index % 2 === 0);
  const rowB = items.filter((_, index) => index % 2 === 1);

  return (
    <div className="frame-marquee" aria-label="All photo booth frames">
      {[rowA, rowB].map((row, rowIndex) => (
        <div key={rowIndex} className="frame-marquee-row">
          <div
            className={`frame-marquee-track${rowIndex === 1 ? " reverse" : ""}`}
            style={{ "--marquee-duration": `${Math.max(18, Math.round(row.length * (rowIndex === 1 ? 2.1 : 1.85)))}s` } as CSSProperties}
          >
            <MarqueeStrips items={row} />
            <MarqueeStrips items={row} clone />
          </div>
        </div>
      ))}
    </div>
  );
}
