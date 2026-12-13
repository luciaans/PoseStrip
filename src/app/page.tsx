import Link from "next/link";
import { ArrowRight, Camera } from "lucide-react";
import { SampleFrame } from "@/components/site";
import { FrameGrid } from "@/components/frame-grid";
import { HeroStrip, Reveal } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { homeDescription, homeTitle, pageMetadata } from "@/lib/seo";
import { boothFrames, frameById } from "@/core/frames";

export const metadata = {
  ...pageMetadata("/", homeTitle, homeDescription),
  title: { absolute: homeTitle },
  verification: { google: "YhvTcopoPLZrgB_vxQTofvR4nS-Qfay1eaensyHVWU4" },
};

export default function Home() {
  const heroStrips = ["velvet-paws", "snack-club", "neko-town"].map((id) => frameById(id)!);
  const featured = ["after-hours", "blue-note", "sunday-grid", "instant-classic"].map((id) => frameById(id)!);

  return <main id="main">
    <section className="hero" data-enter><div className="shell wrap hero-inner">
      <div className="hero-lead">
        <Reveal delay={0}><Badge variant="outline" className="font-mono tracking-widest uppercase">Private · On-device · Instant</Badge></Reveal>
        <Reveal delay={0.08}><h1>Snap. Strip. <span>Print.</span></h1></Reveal>
        <Reveal delay={0.16}><p className="hero-sub">Make photobooth strips right in your browser. No sign-up, no install. Just pose, pick a frame, and download.</p></Reveal>
        <Reveal delay={0.24}><div className="hero-actions">
          <Link prefetch={false} href="/booth/" className={cn(buttonVariants({ size: "lg" }))}><Camera data-icon="inline-start" aria-hidden /> Start photo booth</Link>
          <Link prefetch={false} href="/frames/" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>Browse frames <ArrowRight data-icon="inline-end" aria-hidden /></Link>
        </div></Reveal>
        <Reveal className="justify-self-stretch" delay={0.32}><ul className="hero-meta">
          <li><span className="eyebrow">Frames</span>{boothFrames.length} designs</li>
          <li><span className="eyebrow">Layouts</span>{new Set(boothFrames.map((frame) => frame.layout)).size} formats</li>
          <li><span className="eyebrow">Export</span>PNG · JPEG</li>
        </ul></Reveal>
      </div>
      <div className="strip-fan" role="img" aria-label="Three sample PoseStrip photo strips">
        {heroStrips.map((frame, index) => (
          <HeroStrip className={`fan-item fan-${index}`} key={frame.id} index={index}>
            <SampleFrame frame={frame} offset={index} eager={index === 1} />
          </HeroStrip>
        ))}
      </div>
    </div></section>
    <section className="frame-band"><div className="shell wrap">
      <Reveal className="section-heading">
        <div><p className="eyebrow">Collection</p><h2>Photo booth frames</h2><p>Pick a layout, shoot or upload, and download your print.</p></div>
        <Link prefetch={false} href="/frames/" className={cn(buttonVariants({ variant: "link" }), "h-auto px-0")}>See all frames <ArrowRight data-icon="inline-end" aria-hidden /></Link>
      </Reveal>
      <FrameGrid items={featured} />
    </div></section>
  </main>;
}
