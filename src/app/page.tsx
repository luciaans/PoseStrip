import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SampleFrame, SamplePhoto } from "@/components/site";
import { frames } from "@/core/frames";

const heroSamples = [1, 3, 4];

export default function Home() {
  return <main id="main">
    <section className="hero" data-enter><div className="shell wrap hero-inner">
      <div className="hero-lead">
        <h1>A photo booth{" "}<span>in your browser.</span></h1>
        <div className="hero-copy">
          <p>Take photos or upload your own. Choose from 8 frames and download your strip.</p>
          <div className="hero-actions">
            <Link prefetch={false} href="/booth/" className="button primary">Start photo booth</Link>
            <Link prefetch={false} href="/frames/" className="text-link">Browse frames <ArrowRight size={16} aria-hidden /></Link>
          </div>
          <p className="hero-note">Free to use. Photos stay on your device.</p>
        </div>
      </div>
      <div className="contact-sheet" role="img" aria-label="Three sample photo booth shots of two friends laughing and posing">
        {heroSamples.map((sample, index) => <SamplePhoto
          key={sample}
          sample={sample}
          sizes={`(max-width: 580px) ${index === 0 ? "94vw" : "65vw"}, (max-width: 1356px) 48vw, 620px`}
          eager
        />)}
      </div>
    </div></section>
    <section className="frame-band"><div className="shell wrap">
      <div className="section-heading"><div><h2>Photo booth frames</h2><p>Classic strips, a square grid, or a single instant print.</p></div><Link prefetch={false} href="/frames/" className="text-link">See all frames <ArrowRight size={16} aria-hidden /></Link></div>
      <div className="featured-frames">{[frames[1], frames[2], frames[4], frames[6]].map((frame, i) =>
        <Link prefetch={false} className="frame-card" key={frame.id} href={`/booth/?frame=${frame.id}`}>
          <div className="frame-stage"><SampleFrame frame={frame} offset={i} /></div>
          <div className="frame-caption"><div><strong>{frame.name}</strong><span>{frame.layout}</span></div><ArrowRight size={17} aria-hidden /></div>
        </Link>
      )}</div>
    </div></section>
  </main>;
}
