import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SampleFrame } from "@/components/site";
import { frames } from "@/core/frames";

export const metadata: Metadata = { title: "Photo booth frames", description: "Browse eight original PoseStrip frames for four photo booth layouts." };

export default function FramesPage() {
  return <main id="main" className="shell content-page">
    <h1>Photo booth frames</h1>
    <p className="intro">Choose a frame to open it in the booth.</p>
    <div className="featured-frames">{frames.map((frame, i) =>
      <Link prefetch={false} className="frame-card" href={`/booth/?frame=${frame.id}`} key={frame.id}>
        <div className="frame-stage"><SampleFrame frame={frame} offset={i} /></div>
        <div className="frame-caption"><div><strong>{frame.name}</strong><span>{frame.layout}</span></div><ArrowRight size={17} aria-hidden /></div>
      </Link>
    )}</div>
  </main>;
}
