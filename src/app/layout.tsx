import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PoseStrip — Free Online Photo Booth", template: "%s · PoseStrip" },
  description: "Take photos with your camera or upload your favorites. Make a classic photo strip right in your browser.",
  openGraph: { type: "website", siteName: "PoseStrip", title: "PoseStrip — Free Online Photo Booth", description: "Make a photo strip right in your browser." },
  icons: { icon: "/favicon.ico" },
  other: { "page-type": "software", "site-kind": "software" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-type="software"><body>
    <SiteHeader />
    {children}
    <SiteFooter />
  </body></html>;
}
