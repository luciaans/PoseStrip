import type { Metadata } from "next";

export const siteOrigin = "https://posestrip.web.id";
export const homeTitle = "PoseStrip · Free Online Photo Booth";
export const homeDescription = "Make photobooth strips right in your browser. Private, on-device, and instant — no sign-up or install required.";

const shareImage = {
  url: "/brands/posestrip/og-v1.png",
  width: 1200,
  height: 630,
  alt: "PoseStrip — Snap. Strip. Print. Free online photo booth strips",
};

export function pageMetadata(path: string, title: string, description: string): Metadata {
  const shareTitle = path === "/" ? title : `${title} · PoseStrip`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, siteName: "PoseStrip", title: shareTitle, description, images: [shareImage] },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: [shareImage.url] },
  };
}
