import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of use", description: "Terms for using the PoseStrip photo booth." };

export default function TermsPage() {
  return <main id="main" className="shell content-page prose">
    <p className="eyebrow">Legal</p>
    <h1>Terms of use</h1>
    <h2>Using the booth</h2>
    <p>Use photos you have permission to use. Ask the people in your photos before sharing their images.</p>
    <h2>Saving your work</h2>
    <p>Save any strip you want to keep before closing the booth or starting a new session. Camera access, file downloads and sharing depend on your browser and device.</p>
    <h2>Event links</h2>
    <p>A themed booth may include a link to an event organizer. If you open it, the destination site handles that visit under its own terms.</p>
  </main>;
}
