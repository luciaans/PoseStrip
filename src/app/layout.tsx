import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionProvider } from "@/components/motion";
import { SiteFooter, SiteHeader } from "@/components/site";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "PoseStrip · Free Online Photo Booth", template: "%s · PoseStrip" },
  description: "Take photos with your camera or upload your favorites. Make a classic photo strip right in your browser.",
  openGraph: { type: "website", siteName: "PoseStrip", title: "PoseStrip · Free Online Photo Booth", description: "Make a photo strip right in your browser." },
  icons: { icon: "/brands/posestrip/icon-v4.png" },
};

const themeInit = `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark";}catch(e){}})();`;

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
