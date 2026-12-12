import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/frames/", "/booth/", "/business/", "/privacy/", "/terms/"].map((path) => ({ url: `${siteOrigin}${path}` }));
}
