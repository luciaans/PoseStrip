import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DemoQr } from "@/features/demo-qr";

export const metadata: Metadata = { title: "Demo event QR", robots: { index: false, follow: false } };

export default function DemoQrPage() {
  return <main id="main" className="shell content-page prose">
    <h1>Demo event QR</h1>
    <DemoQr />
    <Link className={cn(buttonVariants({ variant: "outline" }))} href="/booth/">Open public booth</Link>
  </main>;
}
