import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/site";
import "./globals.css";

const display = Space_Grotesk({ subsets: ["latin"], weight: ["700"], variable: "--font-display", display: "swap" });
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "PoseStrip — Free Online Photo Booth", template: "%s · PoseStrip" },
  description: "Take photos with your camera or upload your favorites. Make a classic photo strip right in your browser.",
  openGraph: { type: "website", siteName: "PoseStrip", title: "PoseStrip — Free Online Photo Booth", description: "Make a photo strip right in your browser." },
  icons: { icon: "/brands/posestrip/icon-v2.png" },
};

const themeInit = `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark";}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
    <body>
      <SiteHeader />
      {children}
      <SiteFooter />
    </body>
  </html>;
}
