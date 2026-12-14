import Link from "next/link";
import type { CSSProperties } from "react";
import { Reveal } from "@/components/motion";
import { SampleFrame } from "@/components/site";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Frame } from "@/core/frames";

type ComingSoonFrame = { id: string; name: string; comingSoon: true };
type FrameGridItem = Frame | ComingSoonFrame;

export function FrameGrid({ items, columns = 4, showLayout = true }: { items: FrameGridItem[]; columns?: 2 | 4; showLayout?: boolean }) {
  return <div className={`featured-frames${columns === 2 ? " featured-frames-pair" : ""}`}>{items.map((frame, i) =>
    <Reveal key={frame.id} delay={(i % 4) * .06}>{"comingSoon" in frame ?
      <div className="frame-card" role="group" aria-label={`${frame.name}, coming soon`}>
        <Card className="gap-0 py-0">
          <div className="frame-stage frame-stage-coming-soon" aria-hidden="true">
            <div className="coming-soon-preview">
              <strong className="coming-soon-number">06</strong>
              <span>COMING SOON</span>
            </div>
          </div>
          <div className="frame-caption"><strong>{frame.name}</strong><Badge variant="secondary">Coming soon</Badge></div>
        </Card>
      </div>
      : <Link prefetch={false} className="frame-card" href={`/booth/?frame=${frame.id}`}>
        <Card className="gap-0 py-0">
          <div className="frame-stage" style={{ "--tint": frame.paper } as CSSProperties}><SampleFrame frame={frame} offset={i} /></div>
          <div className="frame-caption"><strong>{frame.name}</strong>{showLayout && <Badge variant="secondary">{frame.layout}</Badge>}</div>
        </Card>
      </Link>}</Reveal>
  )}</div>;
}
