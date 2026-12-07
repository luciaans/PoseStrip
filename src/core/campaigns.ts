import { z } from "zod";
import { frameById } from "./frames";

const identifier = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64);
export const allowedCtaHosts: ReadonlySet<string> = new Set(["example.com"]);

export const campaignSchema = z.object({
  schemaVersion: z.literal(1),
  partnerSlug: identifier,
  campaignId: identifier,
  revision: z.number().int().positive(),
  status: z.enum(["active", "inactive"]),
  brand: z.object({
    name: z.string().min(1).max(60),
    logo: z.string().regex(/^\/brands\/[a-z0-9/-]+-v[1-9]\d*\.png$/).optional(),
    primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  }).strict(),
  frameIds: z.array(z.string().refine((id) => Boolean(frameById(id)))).min(1).max(8)
    .refine((ids) => new Set(ids).size === ids.length),
  cta: z.object({
    label: z.string().min(1).max(48),
    url: z.url().refine((value) => {
      const url = new URL(value);
      return url.protocol === "https:" && allowedCtaHosts.has(url.hostname)
        && !url.username && !url.password && !url.port;
    }),
  }).strict().optional(),
  privacy: z.object({ cloudUpload: z.literal(false) }).strict(),
}).strict();

export type Campaign = z.infer<typeof campaignSchema>;

export const campaigns = [
  campaignSchema.parse({
    schemaVersion: 1,
    partnerSlug: "demo-event",
    campaignId: "demo-001",
    revision: 1,
    status: "active",
    brand: { name: "PoseStrip Demo Event", primaryColor: "#852c3c" },
    frameIds: ["cherry-pop", "night-market"],
    privacy: { cloudUpload: false },
  }),
];

export function campaignBySlug(slug: string) {
  return campaigns.find((campaign) => campaign.partnerSlug === slug && campaign.status === "active");
}

export function eventBoothEnabled(slug: string, hostname: string) {
  if (process.env.NEXT_PUBLIC_EVENT_BOOTH_ENABLED === "true") return true;
  return slug === "demo-event" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}
