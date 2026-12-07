import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { frameTreatmentSymbols, type Frame } from "@/core/frames";
import { HeaderNav } from "./header-nav";
import { ThemeToggle } from "./theme-toggle";

export function Mark() {
  return <Link prefetch={false} href="/" className="mark" aria-label="PoseStrip home">
    <Image src="/brands/posestrip/icon-v2.png" alt="" width={26} height={26} />
    <span>PoseStrip</span>
  </Link>;
}

export function SiteHeader() {
  return <header className="site-header nav"><div className="shell wrap header-inner"><a className="skip-link" href="#main">Skip to content</a>
    <Mark />
    <div className="header-controls">
      <HeaderNav />
      <ThemeToggle />
    </div>
  </div></header>;
}

export function SiteFooter() {
  return <footer className="site-footer closing"><div className="shell wrap footer-inner">
    <div className="footer-brand">
      <Mark />
      <p className="footer-note">
        © 2026 PoseStrip · Built by{" "}
        <a href="https://github.com/luciaans" target="_blank" rel="noopener noreferrer">Lucians K.</a>
        {" & "}
        <a href="https://github.com/Adibayuluthfiansyah" target="_blank" rel="noopener noreferrer">Adibayu Luthfiansyah</a>
      </p>
    </div>
    <nav aria-label="Footer">
      <Link prefetch={false} href="/booth/">Booth</Link>
      <Link prefetch={false} href="/frames/">Frames</Link>
      <Link prefetch={false} href="/privacy/">Privacy</Link>
      <Link prefetch={false} href="/terms/">Terms</Link>
    </nav>
  </div></footer>;
}

export function SamplePhoto({ sample, sizes, eager = false }: { sample: number; sizes: string; eager?: boolean }) {
  const source = `/samples/pose-${sample}`;
  // The responsive WebP files are served directly by the static export.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${source}-240.webp`} srcSet={`${source}-120.webp 120w, ${source}-240.webp 240w, ${source}.webp 520w`}
    alt="" width={520} height={sample === 2 || sample === 3 ? 232 : 231} sizes={sizes} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

export function SampleFrame({ frame, offset = 0 }: { frame: Frame; offset?: number }) {
  const footerStart = Math.max(...frame.slots.map(({ y, h }) => y + h));
  const symbol = frameTreatmentSymbols[frame.treatment];
  const ratio = frame.canvas.width / frame.canvas.height;
  const sizes = {
    "4-cut": "(max-width: 690px) 100px, 170px",
    "3-cut": "(max-width: 690px) 100px, 170px",
    "2×2": "(max-width: 690px) 180px, 260px",
    Polaroid: "(max-width: 690px) 300px, 450px",
  }[frame.layout];
  const style = { "--frame-ratio": ratio, aspectRatio: ratio, backgroundColor: frame.paper, color: frame.ink } as CSSProperties;
  const hasStickers = Boolean(frame.stickers?.length);
  const signatureTop = footerStart + (1 - footerStart) * (hasStickers ? .52 : .53);
  return <div className="sample-frame" aria-hidden style={style}>
    {frame.slots.map(({ x, y, w, h }, index) => {
      const sample = (index + offset) % 6;
      return <div className="sample-photo" key={index}
        style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}>
        <SamplePhoto sample={sample} sizes={sizes} />
      </div>;
    })}
    <span
      className="paper-signature"
      style={{
        top: `${signatureTop * 100}%`,
        left: hasStickers ? "37%" : undefined,
        right: hasStickers ? "27%" : undefined,
        fontSize: hasStickers ? "4.4cqi" : undefined,
      }}
    >
      <span style={{ color: frame.accent }}>{symbol}</span> PoseStrip <span style={{ color: frame.accent }}>{symbol}</span>
    </span>
    {frame.stickers?.map((sticker, index) => (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={index}
        className="sample-sticker"
        src={sticker.src}
        alt=""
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
