"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { eventBoothEnabled } from "@/core/campaigns";

const path = "/booth/?slug=demo-event";
const stableOrigin = process.env.NEXT_PUBLIC_SITE_ORIGIN;

export function DemoQr() {
  const [image, setImage] = useState("");
  const [link, setLink] = useState<string>();
  useEffect(() => {
    let active = true;
    async function generate() {
      if (!eventBoothEnabled("demo-event", window.location.hostname)) return;
      try {
        const url = new URL(path, stableOrigin || window.location.origin).href;
        if (!active) return;
        setLink(url);
        const qr = await QRCode.toDataURL(url, { width: 300, margin: 4, errorCorrectionLevel: "M" });
        if (active) setImage(qr);
      } catch { /* The text link remains available. */ }
    }
    void generate();
    return () => { active = false; };
  }, []);
  return <div className="qr-panel">
    {image && <Image src={image} width={300} height={300} alt="QR code for the PoseStrip demo event booth" unoptimized />}
    {link && <a className="button primary" href={link}>Open demo booth</a>}
  </div>;
}
