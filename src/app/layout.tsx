import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionProvider } from "@/components/motion";
import { SiteFooter, SiteHeader } from "@/components/site";
import { SiteAnalytics } from "@/components/site-analytics";
import { homeDescription, homeTitle, siteOrigin } from "@/lib/seo";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: homeTitle, template: "%s · PoseStrip" },
  description: homeDescription,
  icons: { icon: "/brands/posestrip/icon-v5.png" },
};

const themeInit = `(function(){try{if(localStorage.getItem("theme")==="dark")document.documentElement.dataset.theme="dark";}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
    <body>
      <SiteAnalytics />
      <MotionProvider>
        <SiteHeader />
        {children}
        <SiteFooter />
      </MotionProvider>
    </body>
  </html>;
}
