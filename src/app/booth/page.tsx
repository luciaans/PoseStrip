import type { Metadata } from "next";
import { Suspense } from "react";
import { BoothSkeleton } from "@/components/booth-skeleton";
import { BoothRoute } from "@/features/booth";

export const metadata: Metadata = { title: "Photo booth", description: "Capture or upload photos, edit them and save your PoseStrip." };

export default function BoothPage() {
  return <main id="main" className="shell booth-page">
    <Suspense fallback={<BoothSkeleton />}><BoothRoute /></Suspense>
  </main>;
}
