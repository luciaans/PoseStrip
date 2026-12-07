import Link from "next/link";
import { ArrowRight, Camera } from "lucide-react";
import { SampleFrame } from "@/components/site";
import { frames } from "@/core/frames";

export default function Home() {
  const heroStrips = [frames[0], frames[4], frames[3]];
  const featured = [frames[0], frames[4], frames[5], frames[7]];

  return <main id="main">
    <section className="hero" data-enter><div className="shell wrap hero-inner">
      <div className="hero-kiosk">
        <div className="hero-lead">
          <span className="kiosk-pill">FREE · PRIVATE · IN-BROWSER</span>
          <h1>Snap. Strip. <span>Print.</span></h1>
          <p className="hero-sub">Make photobooth strips right in your browser. No sign-up, no install. Just pose, pick a frame, and download.</p>
          <div className="hero-actions">
            <Link prefetch={false} href="/booth/" className="button primary"><Camera size={18} aria-hidden /> Start photo booth</Link>
            <Link prefetch={false} href="/frames/" className="button secondary">Browse frames <ArrowRight size={16} aria-hidden /></Link>
          </div>
        </div>
        <div className="strip-fan" role="img" aria-label="Three sample PoseStrip photo strips fanned out on a studio mat">
          {heroStrips.map((frame, index) => (
            <div className={`fan-item fan-${index}`} key={frame.id}>
              <SampleFrame frame={frame} offset={index} />
            </div>
          ))}
        </div>
      </div>
    </div></section>
    <section className="frame-band"><div className="shell wrap">
      <div className="section-heading">
        <div><h2>Photo booth frames</h2><p>Pick a layout, shoot or upload, and download your print.</p></div>
        <Link prefetch={false} href="/frames/" className="text-link">See all frames <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <div className="featured-frames">{featured.map((frame, i) =>
        <Link prefetch={false} className="frame-card" key={frame.id} href={`/booth/?frame=${frame.id}`}>
          <div className="frame-stage"><SampleFrame frame={frame} offset={i} /></div>
          <div className="frame-caption">
            <div><strong>{frame.name}</strong><span className="layout-badge">{frame.layout}</span></div>
            <ArrowRight size={17} aria-hidden />
          </div>
        </Link>
      )}</div>
    </div></section>
  </main>;
}
