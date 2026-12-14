import { FrameGrid } from "@/components/frame-grid";
import { pageMetadata } from "@/lib/seo";
import { catOverlayFrames, eventFrames, f1Editions, frames, movieFrames, musicFrames, specialFrames } from "@/core/frames";

export const metadata = pageMetadata("/frames/", "Photo booth frames", "Browse free photo booth frames for PoseStrip, including classic strips, Polaroids, F1, cats, and seasonal designs.");

const originals = frames;
const catEditions = catOverlayFrames;
const jumps = [
  { href: "#originals", label: "Originals" },
  { href: "#special-editions", label: "Special" },
  { href: "#music-frames", label: "Music" },
  { href: "#movie-frames", label: "Movies" },
  { href: "#f1-dev-editions", label: "F1" },
  { href: "#cat-dev-editions", label: "Cats" },
  { href: "#event-frames", label: "Christmas & New Year" },
];

export default function FramesPage() {
  return <main id="main" className="shell content-page frames-page">
    <p className="eyebrow">Collection</p>
    <h1>Photo booth frames</h1>
    <p className="intro">Choose a frame to open it in the booth.</p>
    <nav className="frames-jump" aria-label="Frame collections">
      {jumps.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
    </nav>
    <section className="frames-group" aria-labelledby="originals">
      <div className="frames-group-head">
        <div>
          <h2 id="originals">PoseStrip Originals</h2>
          <p>Clean classic strips and Polaroid layouts.</p>
        </div>
      </div>
      <FrameGrid items={originals} showLayout={false} />
    </section>
    <section className="frames-group" aria-labelledby="special-editions">
      <div className="frames-group-head">
        <div>
          <h2 id="special-editions">PoseStrip Special Editions</h2>
          <p>Signature illustrated strips and custom layouts.</p>
        </div>
      </div>
      <FrameGrid items={specialFrames} showLayout={false} />
    </section>
    <section className="frames-group" aria-labelledby="music-frames">
      <div className="frames-group-head">
        <div>
          <h2 id="music-frames">Music</h2>
          <p>Music player strips inspired by your favorite tracks.</p>
        </div>
      </div>
      <FrameGrid items={musicFrames} showLayout={false} />
    </section>
    <section className="frames-group" aria-labelledby="movie-frames">
      <div className="frames-group-head">
        <div>
          <h2 id="movie-frames">Movies</h2>
          <p>Cinema-inspired strips for big-screen releases.</p>
        </div>
      </div>
      <FrameGrid items={movieFrames} showLayout={false} />
    </section>
    <section className="frames-group" aria-labelledby="f1-dev-editions">
      <div className="frames-group-head">
        <div>
          <h2 id="f1-dev-editions">F1 Editions</h2>
          <p>Team and driver sticker frames.</p>
        </div>
      </div>
      <FrameGrid items={f1Editions} showLayout={false} />
    </section>
    <section className="frames-group" aria-labelledby="cat-dev-editions">
      <div className="frames-group-head">
        <div>
          <h2 id="cat-dev-editions">Cat Editions</h2>
          <p>Playful illustrated cat sticker frames.</p>
        </div>
      </div>
      <FrameGrid items={catEditions} showLayout={false} />
    </section>
    <section className="frames-group" aria-labelledby="event-frames">
      <div className="frames-group-head">
        <div>
          <h2 id="event-frames">Merry Christmas &amp; New Year 2027</h2>
          <p>Frames for Christmas and New Year.</p>
        </div>
      </div>
      <FrameGrid items={eventFrames} showLayout={false} />
    </section>
  </main>;
}
