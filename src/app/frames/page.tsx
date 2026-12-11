import type { CSSProperties } from "react";
import { FrameGrid } from "@/components/frame-grid";
import { pageMetadata } from "@/lib/seo";
import { eventFrames, frames } from "@/core/frames";

export const metadata = pageMetadata("/frames/", "Photo booth frames", "Browse free photo booth frames for PoseStrip, including classic strips, Polaroids, F1, cats, and seasonal designs.");

const originals = frames.filter((frame) => !frame.stickers?.length);
const devEditions = frames.filter((frame) => Boolean(frame.stickers?.length));
const f1EditionIds = new Set(["super-max", "russell-63", "leclerc-16", "hamilton-44", "piastri-81", "lando-04", "kimi-12", "hadjar-06", "russappen-duo", "lando-oscar-duo"]);
const catEditionIds = new Set(["meow-bouquet", "cat-club", "cat-loaf", "evil-larry"]);
const f1Editions = devEditions.filter((frame) => f1EditionIds.has(frame.id));
const catEditions = devEditions.filter((frame) => catEditionIds.has(frame.id));
const otherDevEditions = devEditions.filter((frame) => !f1EditionIds.has(frame.id) && !catEditionIds.has(frame.id));
const f1Teams = [
  { name: "Red Bull Racing", ids: ["super-max", "hadjar-06"], comingSoon: [] },
  { name: "Mercedes", ids: ["russell-63", "kimi-12"], comingSoon: [] },
  { name: "Ferrari", ids: ["leclerc-16", "hamilton-44"], comingSoon: [] },
  { name: "McLaren", ids: ["lando-04", "piastri-81"], comingSoon: [] },
  { name: "Driver Duos", ids: ["russappen-duo", "lando-oscar-duo"], comingSoon: [] },
].map(({ name, ids, comingSoon }) => ({
  name,
  items: [
    ...ids.flatMap((id) => f1Editions.filter((frame) => frame.id === id)),
    ...comingSoon,
  ],
}));
const jumps = [
  { href: "#originals", label: "Originals", count: originals.length },
  { href: "#f1-dev-editions", label: "F1", count: f1Editions.length },
  { href: "#cat-dev-editions", label: "Cats", count: catEditions.length },
  { href: "#event-frames", label: "Events", count: eventFrames.length },
];

export default function FramesPage() {
  return <main id="main" className="shell content-page frames-page">
    <p className="eyebrow">Collection</p>
    <h1>Photo booth frames</h1>
    <p className="intro">Choose a frame to open it in the booth.</p>
    <nav className="frames-jump" aria-label="Frame collections">
      {jumps.map(({ href, label, count }) => <a key={href} href={href}>{label} <span>{count}</span></a>)}
    </nav>
    <section className="frames-group" aria-labelledby="originals">
      <div className="frames-group-head">
        <div>
          <h2 id="originals">PoseStrip Originals</h2>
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
        <div className="f1-team-groups">
          {f1Teams.map(({ name, items }) => <section className="f1-team-group" key={name} aria-label={`${name} frames`}>
            <h4 className="f1-team-heading" style={{ "--team": items[0] && "paper" in items[0] ? items[0].paper : undefined } as CSSProperties}>{name}</h4>
            <FrameGrid items={items} columns={2} />
          </section>)}
        </div>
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
