import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Business",
  description: "Branded browser photo booths and QR experiences for events, pop-ups, and campaigns.",
};

export default function BusinessPage() {
  return (
    <main id="main" className="shell content-page prose">
      <p className="eyebrow">Events &amp; Partnerships</p>
      <h1>PoseStrip for Business</h1>
      <h2>Branded event booths</h2>
      <p>
        Launch a custom-themed PoseStrip booth for weddings, brand activations, campus festivals, and pop-up stores
        with your own name, brand colors, curated frame selection, and call-to-action link.
      </p>
      <h2>Instant QR access</h2>
      <p>
        Guests simply scan a QR code on their phone camera to open your themed booth in the browser—no app
        download, no sign-up, and no hardware kiosk required.
      </p>
      <h2>Privacy-first analytics</h2>
      <p>
        Photos stay on your guests&apos; devices and are never uploaded to PoseStrip. Optional opt-in event
        statistics can measure anonymous session counts, completed exports, and CTA clicks without collecting any
        images or personal metadata.
      </p>
      <p>
        <Link prefetch={false} className="text-link" href="/demo-qr/">Try demo event QR</Link>
      </p>
    </main>
  );
}
