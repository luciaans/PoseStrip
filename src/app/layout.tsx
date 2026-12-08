import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionProvider } from "@/components/motion";
import { SiteFooter, SiteHeader } from "@/components/site";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://posestrip.web.id"),
  title: { default: "PoseStrip · Free Online Photo Booth", template: "%s · PoseStrip" },
  description: "Make photobooth strips right in your browser. Private, on-device, and instant — no sign-up or install required.",
  openGraph: {
    type: "website",
    url: "https://posestrip.web.id/",
    siteName: "PoseStrip",
    title: "PoseStrip · Free Online Photo Booth",
    description: "Make photobooth strips right in your browser. Private, on-device, and instant.",
    images: [
      {
        url: "/brands/posestrip/og-v1.png",
        width: 1200,
        height: 630,
        alt: "PoseStrip — Snap. Strip. Print. Free online photo booth strips",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PoseStrip · Free Online Photo Booth",
    description: "Make photobooth strips right in your browser. Private, on-device, and instant.",
    images: ["/brands/posestrip/og-v1.png"],
  },
  icons: { icon: "/brands/posestrip/icon-v5.png" },
};

const themeInit = `(function(){try{if(localStorage.getItem("theme")==="dark")document.documentElement.dataset.theme="dark";}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
    <body>
      <MotionProvider>
        <SiteHeader />
        {children}
        <SiteFooter />
      </MotionProvider>
    </body>
  </html>;
}
