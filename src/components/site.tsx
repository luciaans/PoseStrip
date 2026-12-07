import Link from "next/link";
import type { CSSProperties } from "react";
import { frameTreatmentSymbols, type Frame } from "@/core/frames";
import { HeaderNav } from "./header-nav";
import { Reveal } from "./motion";
import { ThemeToggle } from "./theme-toggle";

// Inline, so the dark strokes follow the text color in both themes.
function Logo() {
  return <svg viewBox="224 166 792 930" width="27" height="32" aria-hidden>
    <path fill="currentColor" fillRule="evenodd" d="M556 213C566 184 592 166 621 171L914 255C942 264 955 295 949 322L732 1053C723 1082 697 1096 668 1092L360 1005C331 996 315 968 321 940ZM603 238C607 230 617 227 627 230L873 300C887 304 893 316 889 328L838 494C834 507 822 511 811 508L565 439C552 435 544 424 548 411ZM524 490C528 479 538 475 548 478L797 548C810 552 816 563 812 575L762 742C758 755 746 759 735 755L485 686C471 682 463 671 467 658ZM441 737C445 727 456 724 466 727L721 799C734 803 740 814 737 826L685 1012C681 1025 670 1029 659 1026L399 954C386 950 379 939 383 926Z" />
    <path fill="currentColor" d="M669 348a54 54 0 1 0 108 0a54 54 0 1 0 -108 0ZM594 450C604 410 642 385 684 385L745 399C775 420 792 455 788 499ZM589 595a55 55 0 1 0 110 0a55 55 0 1 0 -110 0ZM510 695C523 658 560 633 604 633L662 646C697 667 716 706 710 750ZM513 842a56 56 0 1 0 112 0a56 56 0 1 0 -112 0ZM431 965C443 912 478 882 524 881L586 896C620 918 641 962 634 1019Z" />
    <path className="logo-flash" fill="var(--ring)" d="M300 304L352 262C362 255 376 257 383 267L457 394C462 402 461 408 454 414L430 436C423 442 415 442 409 436L299 331C293 323 294 311 300 304ZM245 436C249 428 258 425 267 428L396 487C403 490 405 496 403 503L394 530C391 538 385 540 377 539L240 517C229 515 224 505 227 495ZM870 757L986 720C996 717 1004 722 1007 731L1013 776C1014 788 1007 796 996 797L880 803C872 804 869 799 869 793L866 768C865 762 866 759 870 757ZM836 862L855 840C860 835 866 835 872 838L967 893C975 899 975 908 969 916L934 960C927 967 917 967 910 960L834 879C830 873 831 868 836 862Z" />
  </svg>;
}

export function Mark() {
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
      <ThemeToggle />
    </Reveal>
  </div></header>;
}

export function SiteFooter() {
  return <footer className="site-footer closing"><div className="shell wrap footer-inner">
    <Reveal className="footer-brand">
      <Mark />
      <p className="footer-note">
        © 2026 PoseStrip · Built by{" "}
        <a href="https://github.com/luciaans" target="_blank" rel="noopener noreferrer">Lucians K.</a>
        {" & "}
        <a href="https://github.com/Adibayuluthfiansyah" target="_blank" rel="noopener noreferrer">Adibayu Luthfiansyah</a>
      </p>
    </Reveal>
    <Reveal delay={.1}><nav aria-label="Footer">
      <Link prefetch={false} href="/booth/">Booth</Link>
      <Link prefetch={false} href="/frames/">Frames</Link>
      <Link prefetch={false} href="/privacy/">Privacy</Link>
      <Link prefetch={false} href="/terms/">Terms</Link>
    </nav></Reveal>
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
