import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { frameTreatmentSymbols, slotPhotoIndex, type Frame } from "@/core/frames";
import { HeaderNav } from "./header-nav";
import { Reveal } from "./motion";
import { ThemeToggle } from "./theme-toggle";

function Logo() {
  return <Image src="/brands/posestrip/icon-v5.png" width={32} height={32} alt="" aria-hidden />;
}

function Mark() {
  return <Link prefetch={false} href="/" className="mark" aria-label="PoseStrip home">
    <Logo />
    <span>PoseStrip</span>
  </Link>;
}

export function SiteHeader() {
  return <header className="site-header nav"><div className="shell wrap header-inner"><a className="skip-link" href="#main">Skip to content</a>
    <Reveal><Mark /></Reveal>
    <Reveal className="header-controls" delay={.08}>
      <HeaderNav />
      <span className="header-divider" aria-hidden />
      <ThemeToggle />
    </Reveal>
  </div></header>;
}

export function SiteFooter() {
  return <footer className="site-footer closing"><div className="shell wrap footer-inner">
    <Reveal className="footer-brand">
      <Mark />
      <p className="footer-note">
        © 2026 PoseStrip · By{" "}
        <a href="https://github.com/luciaans" target="_blank" rel="noopener noreferrer">Lucians</a>
        {", "}
        <a href="https://github.com/Adibayuluthfiansyah" target="_blank" rel="noopener noreferrer">Morn1ngst4r</a>
        {" & "}
        <a href="https://github.com/aw4e" target="_blank" rel="noopener noreferrer">Awe</a>
      </p>
    </Reveal>
    <Reveal delay={.1}><nav aria-label="Footer">
      <a href="https://www.instagram.com/posestrip/" target="_blank" rel="noopener noreferrer">Instagram</a>
      <Link prefetch={false} href="/privacy/">Privacy</Link>
      <Link prefetch={false} href="/terms/">Terms</Link>
    </nav></Reveal>
  </div></footer>;
}

function SamplePhoto({ sample, sizes, eager = false }: { sample: number; sizes: string; eager?: boolean }) {
  const source = `/samples/pose-${sample}`;
  // The responsive WebP files are served directly by the static export.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${source}-240.webp`} srcSet={`${source}-120.webp 120w, ${source}-240.webp 240w, ${source}.webp 520w`}
    alt="" width={520} height={sample === 2 || sample === 3 ? 232 : 231} sizes={sizes} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" />;
}

export function SampleFrame({ frame, offset = 0, eager = false }: { frame: Frame; offset?: number; eager?: boolean }) {
  const footerStart = Math.max(...frame.slots.map(({ y, h }) => y + h));
  const symbol = frameTreatmentSymbols[frame.treatment];
  const ratio = frame.canvas.width / frame.canvas.height;
  const sizes = {
    "4-cut": "(max-width: 690px) 100px, 170px",
    "3-cut": "(max-width: 690px) 100px, 170px",
    "2-cut": "(max-width: 690px) 120px, 200px",
    "2×2": "(max-width: 690px) 180px, 260px",
    Polaroid: "(max-width: 690px) 300px, 450px",
  }[frame.layout];
  const style = { "--frame-ratio": ratio, aspectRatio: ratio, backgroundColor: frame.paper, color: frame.ink } as CSSProperties;
  const hasStickers = Boolean(frame.stickers?.length);
  const signatureTop = footerStart + (1 - footerStart) * (hasStickers ? .56 : .53);
  return <div className="sample-frame" aria-hidden style={style}>
    {frame.slots.map(({ x, y, w, h, rotate }, index) => {
      const sample = (slotPhotoIndex(frame, index) + offset) % 6;
      return <div className="sample-photo" key={index}
        style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`, transform: rotate ? `rotate(${rotate}deg)` : undefined }}>
        <SamplePhoto sample={sample} sizes={sizes} eager={eager && index === 0} />
      </div>;
    })}
    {frame.overlay ? <Image src={frame.overlay.preview} alt="" width={frame.canvas.width} height={frame.canvas.height}
      className="sample-sticker inset-0 h-full w-full" /> : <span
      className="paper-signature"
      style={{
        top: `${signatureTop * 100}%`,
        left: hasStickers ? "8.5%" : undefined,
        right: hasStickers ? "auto" : undefined,
        justifyContent: hasStickers ? "flex-start" : undefined,
        fontSize: hasStickers ? "5.6cqi" : undefined,
      }}
    >
      {hasStickers ? "PoseStrip" : <><span style={{ color: frame.accent }}>{symbol}</span> PoseStrip <span style={{ color: frame.accent }}>{symbol}</span></>}
    </span>}
    {frame.stickers?.map((sticker, index) => (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={index}
        className="sample-sticker"
        src={sticker.src.replace(/^\/frames\//, "/frames/sticker-previews/").replace(/\.png$/, ".webp")}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        style={{
          left: `${sticker.x * 100}%`,
          top: `${sticker.y * 100}%`,
          width: `${sticker.w * 100}%`,
          height: `${sticker.h * 100}%`,
          transform: sticker.rotate ? `rotate(${sticker.rotate}deg)` : undefined,
        }}
      />
    ))}
  </div>;
}
