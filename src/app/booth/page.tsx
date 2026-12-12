import { Suspense } from "react";
import { BoothSkeleton } from "@/components/booth-skeleton";
import { BoothRoute } from "@/features/booth";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/booth/", "Online photo booth", "Take or upload photos, choose a frame, and save your photo strip or Instagram Story. Your photos stay on your device.");

export default function BoothPage() {
  return <main id="main" className="shell booth-page">
    <Suspense fallback={<BoothSkeleton />}><BoothRoute /></Suspense>
  </main>;
}
