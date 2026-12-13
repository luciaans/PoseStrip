import { FrameGrid } from "@/components/frame-grid";
import { pageMetadata } from "@/lib/seo";
import { catOverlayFrames, eventFrames, frames, movieFrames, musicFrames } from "@/core/frames";

export const metadata = pageMetadata("/frames/", "Photo booth frames", "Browse free photo booth frames for PoseStrip, including classic strips, Polaroids, F1, cats, and seasonal designs.");

const originals = frames.filter((frame) => !frame.stickers?.length);
const devEditions = frames.filter((frame) => Boolean(frame.stickers?.length));
const f1EditionIds = new Set(["super-max", "russell-63", "leclerc-16", "hamilton-44", "piastri-81", "lando-04", "kimi-12", "hadjar-06", "russappen-duo", "lando-oscar-duo"]);
const catEditionIds = new Set(["meow-bouquet", "cat-club", "cat-loaf", "evil-larry"]);
const f1Editions = devEditions.filter((frame) => f1EditionIds.has(frame.id));
const catEditions = [...catOverlayFrames, ...devEditions.filter((frame) => catEditionIds.has(frame.id))];
const otherDevEditions = devEditions.filter((frame) => !f1EditionIds.has(frame.id) && !catEditionIds.has(frame.id));
const jumps = [
  { href: "#originals", label: "Originals", count: originals.length },
  { href: "#music-frames", label: "Music", count: musicFrames.length },
  { href: "#movie-frames", label: "Movies", count: movieFrames.length },
  { href: "#f1-dev-editions", label: "F1", count: f1Editions.length },
  { href: "#cat-dev-editions", label: "Cats", count: catEditions.length },
  { href: "#event-frames", label: "Christmas & New Year", count: eventFrames.length },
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
    <section className="frames-group" aria-labelledby="music-frames">
      <div className="frames-group-head">
        <div>
          <h2 id="music-frames">Music</h2>
          <p>Music player strips inspired by your favorite tracks.</p>
        </div>
      </div>
      <FrameGrid items={musicFrames} />
    </section>
    <section className="frames-group" aria-labelledby="movie-frames">
      <div className="frames-group-head">
        <div>
          <h2 id="movie-frames">Movies</h2>
          <p>Cinema-inspired strips for big-screen releases.</p>
        </div>
      </div>
      <FrameGrid items={movieFrames} />
    </section>
    <section className="frames-group" aria-labelledby="f1-dev-editions">
      <div className="frames-group-head">
        <div>
          <h2 id="f1-dev-editions">F1 Editions</h2>
          <p>Team and driver sticker frames.</p>
        </div>
      </div>
      <FrameGrid items={f1Editions} />
    </section>
    <section className="frames-group" aria-labelledby="cat-dev-editions">
      <div className="frames-group-head">
        <div>
          <h2 id="cat-dev-editions">Cat Editions</h2>
          <p>Playful illustrated cat sticker frames.</p>
        </div>
      </div>
      <FrameGrid items={catEditions} />
    </section>
    {otherDevEditions.length > 0 && <section className="frames-group" aria-labelledby="other-dev-editions">
      <div className="frames-group-head">
        <div>
          <h2 id="other-dev-editions">Other Dev Editions</h2>
        </div>
      </div>
      <FrameGrid items={otherDevEditions} />
    </section>}
    <section className="frames-group" aria-labelledby="event-frames">
      <div className="frames-group-head">
        <div>
          <h2 id="event-frames">Merry Christmas &amp; New Year 2027</h2>
          <p>Frames for Christmas and New Year.</p>
        </div>
      </div>
      <FrameGrid items={eventFrames} />
    </section>
  </main>;
}
