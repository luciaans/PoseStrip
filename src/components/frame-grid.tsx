import Link from "next/link";
import { Reveal } from "@/components/motion";
import { SampleFrame } from "@/components/site";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Frame } from "@/core/frames";

export function FrameGrid({ items }: { items: Frame[] }) {
  return <div className="featured-frames">{items.map((frame, i) =>
    <Reveal key={frame.id} delay={(i % 4) * .06}><Link prefetch={false} className="frame-card" href={`/booth/?frame=${frame.id}`}>
      <Card className="gap-0 py-0">
        <div className="frame-stage"><SampleFrame frame={frame} offset={i} /></div>
        <div className="frame-caption"><strong>{frame.name}</strong><Badge variant="secondary">{frame.layout}</Badge></div>
      </Card>
    </Link></Reveal>
  )}</div>;
}
