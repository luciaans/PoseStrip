import { describe, expect, it, vi } from "vitest";
import { campaigns, campaignBySlug, campaignSchema, eventBoothEnabled } from "../../src/core/campaigns";
import { boothFrames, catOverlayFrames, doomsdayBundleFrames, duneBundleFrames, eventFrames, f1Editions, frameCollections, framePhotoCount, frames, frameSchema, musicFrames, slotPhotoIndex, specialFrames } from "../../src/core/frames";
import { defaultEdit, photoPlacement, readImageHeader } from "../../src/core/photo";
import { telemetrySchema } from "../../supabase/functions/_shared/telemetry";

describe("frame and campaign contracts", () => {
  it("provides at least two unique designs for each supported layout and rejects remote stickers", () => {
    expect(new Set(frames.map((frame) => frame.id)).size).toBe(frames.length);
    for (const layout of ["4-cut", "3-cut", "2×2", "Polaroid"]) {
      expect(frames.filter((frame) => frame.layout === layout).length).toBeGreaterThanOrEqual(2);
    }
    const frame = frames[0];
    expect(frameSchema.safeParse({
      ...frame,
      stickers: [{ src: "https://example.com/cat.png", x: 0.1, y: 0.85, w: 0.2, h: 0.1 }],
    }).success).toBe(false);
  });
  it("rejects invalid dimensions, overlapping slots and incorrect slot counts", () => {
    const frame = frames[0];
    expect(frameSchema.safeParse({ ...frame, canvas: { width: 3600, height: 3600 } }).success).toBe(false);
    expect(frameSchema.safeParse({ ...frame, slots: [{ ...frame.slots[0], x: .9 }, ...frame.slots.slice(1)] }).success).toBe(false);
    expect(frameSchema.safeParse({ ...frame, slots: [frame.slots[0], ...frame.slots.slice(0, 3)] }).success).toBe(false);
    expect(frameSchema.safeParse({ ...frame, slots: frame.slots.slice(0, 2) }).success).toBe(false);
  });
  it("keeps the default synthetic demo on the local preview", () => {
    vi.stubEnv("NEXT_PUBLIC_EVENT_BOOTH_ENABLED", "");
    try {
      expect(eventBoothEnabled("demo-event", "127.0.0.1")).toBe(true);
      expect(eventBoothEnabled("demo-event", "preview.example")).toBe(false);
      expect(eventBoothEnabled("partner", "127.0.0.1")).toBe(false);
      vi.stubEnv("NEXT_PUBLIC_EVENT_BOOTH_ENABLED", "true");
      expect(eventBoothEnabled("partner", "preview.example")).toBe(true);
    } finally { vi.unstubAllEnvs(); }
  });
  it("rejects invalid references, remote logos and unapproved CTAs", () => {
    const demo = campaigns[0];
    expect(campaignBySlug(demo.partnerSlug)).toBe(demo);
    expect(campaignBySlug("missing")).toBeUndefined();
    expect(campaignSchema.safeParse({ ...demo, frameIds: ["no-such-frame"] }).success).toBe(false);
    expect(campaignSchema.safeParse({ ...demo, brand: { ...demo.brand, logo: "https://example.com/logo.png" } }).success).toBe(false);
    for (const url of ["http://example.com", "https://example.com.unapproved.test", "javascript:alert(1)", "https://user@example.com"]) {
      expect(campaignSchema.safeParse({ ...demo, cta: { label: "Learn more", url } }).success).toBe(false);
    }
    expect(campaignSchema.safeParse({ ...demo, cta: { label: "Learn more", url: "https://example.com/events" } }).success).toBe(true);
  });
  it("registers the imported original and event frames with unique IDs and slot photo mapping", () => {
    expect(new Set(boothFrames.map((frame) => frame.id)).size).toBe(boothFrames.length);
    // Every booth frame is in exactly one picker group.
    expect(frameCollections.flatMap((group) => group.items.map((frame) => frame.id)).sort()).toEqual(boothFrames.map((frame) => frame.id).sort());
    for (const id of ["meowy-christmas", "midnight-meows", "2027-midnight", "christmas"]) {
      expect(eventFrames.some((frame) => frame.id === id)).toBe(true);
    }
    for (const id of ["the-good-times", "posestrip-airways", "dear-you-v2", "midnight-bow-v2", "sunday-archive", "velvet-stars", "instant-three", "midnight-bow"]) {
      const found = specialFrames.find((frame) => frame.id === id);
      expect(found).toBeDefined();
      expect(found?.stickers).toBeUndefined();
    }
    const bow = specialFrames.find((frame) => frame.id === "midnight-bow")!;
    expect(bow.slots.length).toBe(8);
    expect(framePhotoCount(bow)).toBe(4);
    expect(slotPhotoIndex(bow, 4)).toBe(3);
    expect(slotPhotoIndex(bow, 7)).toBe(0);
    for (const id of [
      "stuck-lany",
      "miss-me-keshi",
      "about-you-the-1975",
      "seasons-wave-to-earth",
      "backburner-niki",
      "dance-with-me-bruno-mars",
      "a-sorrowful-reunion-reality-club",
      "i-wanna-be-yours-arctic-monkeys",
    ]) {
      expect(musicFrames.some((frame) => frame.id === id)).toBe(true);
    }
    for (const id of ["velvet-paws", "snack-club", "neko-town", "cat-pop", "meow-bouquet", "cat-club", "evil-larry", "cat-loaf"]) {
      expect(catOverlayFrames.some((frame) => frame.id === id)).toBe(true);
    }
    for (const id of [
      "super-max",
      "hadjar-06",
      "russell-63",
      "kimi-12",
      "leclerc-16",
      "hamilton-44",
      "lando-04",
      "piastri-81",
      "russappen-duo",
      "lando-oscar-duo",
    ]) {
      expect(f1Editions.some((frame) => frame.id === id)).toBe(true);
    }
    for (const id of ["dune-part-three-sundown", "dune-part-three-mirage", "dune-part-three-throne", "dune-arrakis"]) {
      expect(duneBundleFrames.some((frame) => frame.id === id)).toBe(true);
    }
    for (const id of ["doomsday-archive-35", "doomsday-relic-lines", "doomsday-silhouette-mist", "doctor-doom-emerald"]) {
      expect(doomsdayBundleFrames.some((frame) => frame.id === id)).toBe(true);
    }
  });
});

describe("photo handling", () => {
  it("centers contain and cover independently, with bounded crop pan", () => {
    expect(photoPlacement(400, 200, 100, 100, defaultEdit)).toEqual({ w: 200, h: 100, x: -50, y: 0 });
    expect(photoPlacement(400, 200, 100, 100, { ...defaultEdit, fit: "contain" })).toEqual({ w: 100, h: 50, x: 0, y: 25 });
    expect(photoPlacement(400, 200, 100, 100, { ...defaultEdit, x: 1 })).toEqual({ w: 200, h: 100, x: 0, y: 0 });
  });
  it("reads JPEG and PNG dimensions by signature and rejects malformed headers", () => {
    const png = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,1,0,0,0,0,128]);
    expect(readImageHeader(png.buffer)).toEqual({ type: "image/png", width: 256, height: 128 });
    const jpg = Uint8Array.from([255,216,255,192,0,11,8,0,128,1,0,1,1,17,0]);
    expect(readImageHeader(jpg.buffer)).toEqual({ type: "image/jpeg", width: 256, height: 128 });
    expect(() => readImageHeader(jpg.slice(0, 7).buffer)).toThrow(/valid JPG or PNG/);
  });
});

it("accepts only telemetry contract fields and requires an export attempt ID", () => {
  const data = {
    event_id: "180cfad4-82df-454d-9bdb-c41880a76ac4",
    session_id: "180cfad4-82df-454d-9bdb-c41880a76ac5",
    campaign_id: "demo-001",
    event_name: "session_started",
    device_class: "mobile",
    client_timestamp: "2026-11-30T00:00:00.000Z",
  };
  expect(telemetrySchema.safeParse(data).success).toBe(true);
  expect(telemetrySchema.safeParse({ ...data, filename: "example.png" }).success).toBe(false);
  expect(telemetrySchema.safeParse({ ...data, event_name: "export_completed" }).success).toBe(false);
  expect(telemetrySchema.safeParse({ ...data, event_name: "export_completed", attempt_id: data.event_id }).success).toBe(true);
});
