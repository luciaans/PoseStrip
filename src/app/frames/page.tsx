import type { Metadata } from "next";
import { FrameGrid } from "@/components/frame-grid";
import { eventFrames, frames } from "@/core/frames";

export const metadata: Metadata = { title: "Photo booth frames", description: "Browse PoseStrip Originals, Dev Editions, and frames for seasonal events." };

const originals = frames.filter((frame) => !frame.stickers?.length);
const devEditions = frames.filter((frame) => Boolean(frame.stickers?.length));
const f1EditionIds = new Set(["super-max", "russell-63", "leclerc-16", "piastri-81", "kimi-12"]);
const catEditionIds = new Set(["meow-bouquet", "cat-club", "cat-loaf"]);
const f1Editions = devEditions.filter((frame) => f1EditionIds.has(frame.id));
const catEditions = devEditions.filter((frame) => catEditionIds.has(frame.id));
const otherDevEditions = devEditions.filter((frame) => !f1EditionIds.has(frame.id) && !catEditionIds.has(frame.id));

export default function FramesPage() {
  return <main id="main" className="shell content-page">
    <p className="eyebrow">Collection</p>
    <h1>Photo booth frames</h1>
    <p className="intro">Choose a frame to open it in the booth.</p>
    <section className="frames-group">
      <div className="frames-group-head">
        <div>
          <h2>PoseStrip Originals</h2>
          <p>Clean classic strips and Polaroid layouts.</p>
        </div>
      </div>
      <FrameGrid items={originals} />
    </section>
    <section className="frames-group">
      <div className="frames-group-head">
        <div>
          <h2>Dev Editions</h2>
          <p>Custom illustrated sticker frames crafted by the PoseStrip devs.</p>
        </div>
      </div>
      <section className="dev-edition-subgroup" aria-labelledby="f1-dev-editions">
        <div className="frames-group-head"><h3 id="f1-dev-editions">F1 Editions</h3></div>
        <FrameGrid items={f1Editions} />
      </section>
      <section className="dev-edition-subgroup" aria-labelledby="cat-dev-editions">
        <div className="frames-group-head"><h3 id="cat-dev-editions">Cat Editions</h3></div>
        <FrameGrid items={catEditions} />
      </section>
      {otherDevEditions.length > 0 && <section className="dev-edition-subgroup" aria-labelledby="other-dev-editions">
        <div className="frames-group-head"><h3 id="other-dev-editions">Other Dev Editions</h3></div>
        <FrameGrid items={otherDevEditions} />
      </section>}
    </section>
    <section className="frames-group" aria-labelledby="event-frames">
      <div className="frames-group-head">
        <div>
          <h2 id="event-frames">Events</h2>
          <p>Frames for Christmas and New Year.</p>
        </div>
      </div>
      <FrameGrid items={eventFrames} />
    </section>
  </main>;
}
