import type { Metadata } from "next";
import { Suspense } from "react";
import { BoothRoute } from "@/features/booth";

export const metadata: Metadata = { title: "Photo booth", description: "Capture or upload photos, edit them and save your PoseStrip." };

export default function BoothPage() {
  return <main id="main" className="shell booth-page">
    <Suspense fallback={<p role="status">Opening the photo booth…</p>}><BoothRoute /></Suspense>
  </main>;
}
