import type { Metadata } from "next";
import Link from "next/link";
import { DemoQr } from "@/features/demo-qr";

export const metadata: Metadata = { title: "Demo event QR", robots: { index: false, follow: false } };

export default function DemoQrPage() {
  return <main id="main" className="shell content-page prose">
    <h1>Demo event QR</h1>
    <DemoQr />
    <Link className="text-link" href="/booth/">Open public booth</Link>
  </main>;
}
