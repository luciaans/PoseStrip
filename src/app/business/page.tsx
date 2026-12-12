import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/business/", "Business", "Branded browser photo booths for events, pop-ups, and campaigns.");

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
      <h2>Instant browser access</h2>
      <p>
        Guests open a link to your themed booth and start taking photos in their browser. No app download,
        sign-up, or hardware kiosk required.
      </p>
      <h2>Privacy-first analytics</h2>
      <p>
        Photos stay on your guests&apos; devices and are never uploaded to PoseStrip. Optional opt-in event
        statistics can measure anonymous session counts, completed exports, and CTA clicks without collecting any
        images or personal metadata.
      </p>
      <h2>Event inquiries</h2>
      <p>
        Planning an event? Email us at{" "}
        <a className="font-medium text-foreground underline underline-offset-4" href="mailto:business@posestrip.web.id?subject=PoseStrip%20for%20Business%20-%20Inquiry">
          business@posestrip.web.id
        </a>.
      </p>
    </main>
  );
}
