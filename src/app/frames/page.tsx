import type { Metadata } from "next";
import { FrameGrid } from "@/components/frame-grid";
import { frames } from "@/core/frames";

export const metadata: Metadata = { title: "Photo booth frames", description: "Browse nine original PoseStrip frames for four photo booth layouts." };

export default function FramesPage() {
  return <main id="main" className="shell content-page">
    <p className="eyebrow">Collection</p>
    <h1>Photo booth frames</h1>
    <p className="intro">Choose a frame to open it in the booth.</p>
    <FrameGrid items={frames} />
  </main>;
}
