import { z } from "zod";

const dimension = z.number().int().min(160).max(3600);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const frameAsset = z.string().regex(/^\/frames\/[a-z0-9/-]+-v[1-9]\d*\.png$/);
const slotSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  w: z.number().finite().gt(0).max(1),
  h: z.number().finite().gt(0).max(1),
}).strict();

const stickerSchema = z.object({
  src: frameAsset,
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  w: z.number().finite().gt(0).max(1),
  h: z.number().finite().gt(0).max(1),
  rotate: z.number().finite().min(-45).max(45).optional(),
}).strict();

export const frameSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(40),
  layout: z.enum(["4-cut", "3-cut", "2×2", "Polaroid"]),
  canvas: z.object({ width: dimension, height: dimension }).strict(),
  slots: z.array(slotSchema).min(1).max(4),
  paper: color,
  ink: color,
  accent: color,
  treatment: z.enum(["plain", "stars", "checker", "dots"]),
  stickers: z.array(stickerSchema).max(6).optional(),
  overlay: z.object({
    src: frameAsset,
    preview: z.string().regex(/^\/frames\/events\/webp\/[a-z0-9-]+-v[1-9]\d*\.webp$/),
  }).strict().optional(),
}).strict().superRefine(({ canvas, slots, layout }, ctx) => {
  const counts = { "4-cut": 4, "3-cut": 3, "2×2": 4, Polaroid: 1 };
  if (canvas.width * canvas.height > 4_320_000) ctx.addIssue({ code: "custom", message: "Canvas exceeds the pixel budget" });
  if (slots.length !== counts[layout]) ctx.addIssue({ code: "custom", message: "Slot count does not match the layout" });
  slots.forEach(({ x, y, w, h }, index) => {
    const overlaps = slots.slice(0, index).some((other) =>
      x < other.x + other.w && x + w > other.x && y < other.y + other.h && y + h > other.y);
    if (x + w > 1 || y + h > 1 || overlaps) {
      ctx.addIssue({ code: "custom", path: ["slots", index], message: "Slots must fit inside the frame without overlapping" });
    }
  });
});

export type Frame = z.infer<typeof frameSchema>;
export type Slot = Frame["slots"][number];

export const frameTreatmentSymbols = { plain: "—", stars: "✦", dots: "●", checker: "▪" } satisfies Record<Frame["treatment"], string>;

const layouts = {
  "4-cut": { canvas: { width: 1000, height: 3000 }, slots: [.045, .274, .503, .732].map((y) => ({ x: .075, y, w: .85, h: .21 })) },
  "3-cut": { canvas: { width: 1000, height: 2500 }, slots: [.055, .349, .643].map((y) => ({ x: .075, y, w: .85, h: .267 })) },
  "2×2": { canvas: { width: 1600, height: 1600 }, slots: [.06, .486].flatMap((y) => [.06, .51].map((x) => ({ x, y, w: .43, h: .4 }))) },
  Polaroid: { canvas: { width: 1400, height: 1650 }, slots: [{ x: .065, y: .055, w: .87, h: .81 }] },
} satisfies Record<Frame["layout"], { canvas: Frame["canvas"]; slots: Slot[] }>;

function makeFrame(id: string, name: string, layout: Frame["layout"], paper: string, ink: string, accent: string, treatment: Frame["treatment"]) {
  return frameSchema.parse({ schemaVersion: 1, id, name, layout, ...layouts[layout], paper, ink, accent, treatment });
}

export const frames = [
  makeFrame("after-hours", "After Hours", "4-cut", "#242027", "#fff3e3", "#ff784a", "stars"),
  makeFrame("paper-trail", "Paper Trail", "4-cut", "#fff4e3", "#31251e", "#d85037", "plain"),
  makeFrame("cherry-pop", "Cherry Pop", "3-cut", "#f4aab6", "#581d32", "#9b2744", "stars"),
  makeFrame("blue-note", "Blue Note", "3-cut", "#3563a2", "#ffffff", "#a9d4ef", "dots"),
  frameSchema.parse({
    schemaVersion: 1,
    id: "meow-bouquet",
    name: "Meow Bouquet",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#f8ecee",
    ink: "#4a2530",
    accent: "#c9384f",
    treatment: "stars",
    stickers: [
      { src: "/frames/cat-roses/cat-glasses-v1.png", x: 0.02, y: 0.01, w: 0.23, h: 0.105, rotate: -7 },
      { src: "/frames/cat-roses/cat-hug-v1.png", x: 0.74, y: 0.015, w: 0.24, h: 0.11, rotate: 5 },
      { src: "/frames/cat-roses/cat-heart-v1.png", x: 0.015, y: 0.255, w: 0.21, h: 0.14, rotate: 5 },
      { src: "/frames/cat-roses/cat-rose-v1.png", x: 0.74, y: 0.515, w: 0.24, h: 0.135, rotate: -6 },
      { src: "/frames/cat-roses/cat-strawberry-v1.png", x: 0.02, y: 0.745, w: 0.21, h: 0.125, rotate: -5 },
      { src: "/frames/cat-roses/cat-bouquet-v1.png", x: 0.55, y: 0.815, w: 0.41, h: 0.175, rotate: 3 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "cat-club",
    name: "Cat Club",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#dde5ed",
    ink: "#1b2430",
    accent: "#2f5d8c",
    treatment: "dots",
    stickers: [
      { src: "/frames/cat-club/cat-shades-v1.png", x: 0.02, y: 0.01, w: 0.24, h: 0.105, rotate: -6 },
      { src: "/frames/cat-club/cat-banana-v1.png", x: 0.77, y: 0.008, w: 0.21, h: 0.12, rotate: 6 },
      { src: "/frames/cat-club/cat-polite-v1.png", x: 0.015, y: 0.255, w: 0.22, h: 0.13, rotate: 4 },
      { src: "/frames/cat-club/cat-thumbsup-v1.png", x: 0.74, y: 0.51, w: 0.24, h: 0.135, rotate: -5 },
      { src: "/frames/cat-club/cat-knife-v1.png", x: 0.02, y: 0.75, w: 0.22, h: 0.115, rotate: -4 },
      { src: "/frames/cat-club/cat-tuxedo-v1.png", x: 0.64, y: 0.82, w: 0.32, h: 0.165, rotate: 2 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "super-max",
    name: "Maxie #03",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#121f45",
    ink: "#ffffff",
    accent: "#e10600",
    treatment: "checker",
    stickers: [
      { src: "/frames/super-max/max-logo-v4.png", x: 0.02, y: 0.008, w: 0.46, h: 0.105, rotate: -4 },
      { src: "/frames/super-max/max-portrait-white-v1.png", x: 0.7, y: 0.005, w: 0.28, h: 0.135, rotate: 4 },
      { src: "/frames/super-max/max-cat-trophy-v1.png", x: 0.008, y: 0.235, w: 0.29, h: 0.15, rotate: -4 },
      { src: "/frames/super-max/max-helmet-v1.png", x: 0.66, y: 0.495, w: 0.32, h: 0.135, rotate: 4 },
      { src: "/frames/super-max/max-portrait-v1.png", x: 0.015, y: 0.69, w: 0.27, h: 0.15, rotate: -6 },
      { src: "/frames/super-max/max-victory-v4.png", x: 0.49, y: 0.825, w: 0.48, h: 0.16, rotate: 0 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "cat-loaf",
    name: "Cat Loaf",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#f5e8d0",
    ink: "#4a2e1b",
    accent: "#c47a3a",
    treatment: "dots",
    stickers: [
      { src: "/frames/cat-loaf/loaf-blep-v1.png", x: 0.015, y: 0.01, w: 0.25, h: 0.105, rotate: -6 },
      { src: "/frames/cat-loaf/loaf-ears-v1.png", x: 0.72, y: 0.008, w: 0.26, h: 0.11, rotate: 5 },
      { src: "/frames/cat-loaf/loaf-void-v1.png", x: 0.01, y: 0.255, w: 0.24, h: 0.115, rotate: 5 },
      { src: "/frames/cat-loaf/loaf-ginger-v1.png", x: 0.73, y: 0.515, w: 0.25, h: 0.115, rotate: -5 },
      { src: "/frames/cat-loaf/loaf-tux-v1.png", x: 0.015, y: 0.74, w: 0.24, h: 0.115, rotate: -6 },
      { src: "/frames/cat-loaf/loaf-white-v1.png", x: 0.6, y: 0.835, w: 0.35, h: 0.15, rotate: 3 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "russell-63",
    name: "Russell #63",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#6ce7d3",
    ink: "#092b28",
    accent: "#007a73",
    treatment: "checker",
    stickers: [
      { src: "/frames/russell-63/gr-logo-v2.png", x: 0.02, y: 0.008, w: 0.36, h: 0.105, rotate: -4 },
      { src: "/frames/russell-63/gr-look-left-v1.png", x: 0.69, y: 0.005, w: 0.29, h: 0.145, rotate: 4 },
      { src: "/frames/russell-63/gr-portrait-v4.png", x: 0.008, y: 0.235, w: 0.29, h: 0.15, rotate: -4 },
      { src: "/frames/russell-63/gr-helmet-v3.png", x: 0.69, y: 0.5, w: 0.29, h: 0.135, rotate: 5 },
      { src: "/frames/russell-63/gr-portrait-v3.png", x: 0.01, y: 0.705, w: 0.34, h: 0.145, rotate: -5 },
      { src: "/frames/russell-63/gr-tpose-v3.png", x: 0.48, y: 0.825, w: 0.49, h: 0.165, rotate: 0 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "leclerc-16",
    name: "Leclerc #16",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#c9141d",
    ink: "#ffffff",
    accent: "#fff200",
    treatment: "checker",
    stickers: [
      { src: "/frames/leclerc-16/cl-logo-v1.png", x: 0.02, y: 0.008, w: 0.36, h: 0.105, rotate: -4 },
      { src: "/frames/leclerc-16/cl-portrait-v1.png", x: 0.69, y: 0.005, w: 0.29, h: 0.14, rotate: 4 },
      { src: "/frames/leclerc-16/cl-banana-v1.png", x: 0.008, y: 0.23, w: 0.26, h: 0.15, rotate: -5 },
      { src: "/frames/leclerc-16/cl-helmet-v1.png", x: 0.69, y: 0.5, w: 0.29, h: 0.13, rotate: 5 },
      { src: "/frames/leclerc-16/cl-stars-v1.png", x: 0.008, y: 0.715, w: 0.27, h: 0.15, rotate: -4 },
      { src: "/frames/leclerc-16/cl-victory-v1.png", x: 0.5, y: 0.83, w: 0.46, h: 0.16, rotate: 0 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "hamilton-44",
    name: "Hamilton #44",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#c9141d",
    ink: "#ffffff",
    accent: "#fff200",
    treatment: "checker",
    stickers: [
      { src: "/frames/hamilton-44/lh-logo-v1.png", x: 0.02, y: 0.008, w: 0.36, h: 0.105, rotate: -4 },
      { src: "/frames/hamilton-44/lh-kiss-v1.png", x: 0.69, y: 0.005, w: 0.29, h: 0.14, rotate: 4 },
      { src: "/frames/hamilton-44/lh-face-v1.png", x: 0.008, y: 0.23, w: 0.26, h: 0.15, rotate: -5 },
      { src: "/frames/hamilton-44/lh-helmet-v1.png", x: 0.69, y: 0.5, w: 0.29, h: 0.13, rotate: 5 },
      { src: "/frames/hamilton-44/lh-driver-v1.png", x: 0.008, y: 0.715, w: 0.27, h: 0.15, rotate: -4 },
      { src: "/frames/hamilton-44/lh-fists-v1.png", x: 0.5, y: 0.83, w: 0.46, h: 0.16, rotate: 0 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "piastri-81",
    name: "Piastri #81",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#ff8000",
    ink: "#141416",
    accent: "#0090d0",
    treatment: "checker",
    stickers: [
      { src: "/frames/piastri-81/op-logo-v2.png", x: 0.02, y: 0.008, w: 0.36, h: 0.105, rotate: -4 },
      { src: "/frames/piastri-81/op-portrait-v1.png", x: 0.69, y: 0.005, w: 0.29, h: 0.14, rotate: 4 },
      { src: "/frames/piastri-81/op-croissant-v1.png", x: 0.008, y: 0.235, w: 0.27, h: 0.145, rotate: -4 },
      { src: "/frames/piastri-81/op-helmet-v1.png", x: 0.69, y: 0.5, w: 0.29, h: 0.13, rotate: 5 },
      { src: "/frames/piastri-81/op-cringe-v1.png", x: 0.008, y: 0.72, w: 0.26, h: 0.145, rotate: -4 },
      { src: "/frames/piastri-81/op-victory-v1.png", x: 0.5, y: 0.83, w: 0.46, h: 0.16, rotate: 0 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "lando-04",
    name: "Lando #04",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#ff8000",
    ink: "#141416",
    accent: "#0090d0",
    treatment: "checker",
    stickers: [
      { src: "/frames/lando-04/ln-logo-v1.png", x: 0.02, y: 0.008, w: 0.42, h: 0.12, rotate: -4 },
      { src: "/frames/lando-04/ln-thumb-v1.png", x: 0.69, y: 0.005, w: 0.29, h: 0.15, rotate: 4 },
      { src: "/frames/lando-04/ln-peace-v2.png", x: 0.015, y: 0.7, w: 0.26, h: 0.14, rotate: -4 },
      { src: "/frames/lando-04/ln-helmet-v1.png", x: 0.67, y: 0.5, w: 0.32, h: 0.14, rotate: 5 },
      { src: "/frames/lando-04/ln-kid-v1.png", x: 0.008, y: 0.235, w: 0.26, h: 0.14, rotate: -4 },
      { src: "/frames/lando-04/ln-driver-v1.png", x: 0.52, y: 0.815, w: 0.46, h: 0.18, rotate: 0 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "kimi-12",
    name: "Kimi #12",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#6ce7d3",
    ink: "#092b28",
    accent: "#007a73",
    treatment: "checker",
    stickers: [
      { src: "/frames/kimi-12/ka-logo-v1.png", x: 0.02, y: 0.008, w: 0.36, h: 0.105, rotate: -4 },
      { src: "/frames/kimi-12/ka-bow-v1.png", x: 0.69, y: 0.005, w: 0.29, h: 0.15, rotate: 4 },
      { src: "/frames/kimi-12/ka-labubu-v3.png", x: 0.008, y: 0.235, w: 0.26, h: 0.16, rotate: -4 },
      { src: "/frames/kimi-12/ka-helmet-v1.png", x: 0.69, y: 0.5, w: 0.29, h: 0.13, rotate: 5 },
      { src: "/frames/kimi-12/ka-celebration-v3.png", x: 0.54, y: 0.815, w: 0.44, h: 0.175, rotate: -5 },
      { src: "/frames/kimi-12/ka-italian-v3.png", x: 0.01, y: 0.715, w: 0.26, h: 0.15, rotate: 0 },
    ],
  }),
  makeFrame("sunday-grid", "Sunday Grid", "2×2", "#f4dc88", "#3a2822", "#9a502d", "checker"),
  makeFrame("match-point", "Match Point", "2×2", "#cbdca5", "#233723", "#517455", "dots"),
  makeFrame("instant-classic", "Instant Classic", "Polaroid", "#fbf0df", "#372624", "#c54732", "plain"),
  makeFrame("night-market", "Night Market", "Polaroid", "#7d3040", "#fff5df", "#f4ae82", "checker"),
];

const eventCanvas = { width: 1080, height: 2700 };
const eventSlots = [210, 979, 1748].map((y) => ({
  x: 54 / eventCanvas.width,
  y: y / eventCanvas.height,
  w: 972 / eventCanvas.width,
  h: 729 / eventCanvas.height,
}));

function makeEventFrame(id: string, name: string, paper: string, ink: string, accent: string) {
  return frameSchema.parse({
    schemaVersion: 1, id, name, layout: "3-cut", canvas: eventCanvas, slots: eventSlots,
    paper, ink, accent, treatment: "stars",
    overlay: { src: `/frames/events/${id}-v1.png`, preview: `/frames/events/webp/${id}-v1.webp` },
  });
}

export const eventFrames = [
  makeEventFrame("wrapped-with-love", "Wrapped with Love", "#f9dfdc", "#9b2231", "#c52f43"),
  makeEventFrame("merry-christmas", "Merry Christmas", "#f2e9d8", "#185034", "#a92735"),
  makeEventFrame("winter-village", "Winter Village", "#931e25", "#fff7e8", "#f3bc93"),
  makeEventFrame("dear-2027", "Dear 2027", "#f5ece3", "#8c2530", "#b44246"),
  makeEventFrame("christmas-gingham", "Christmas Gingham", "#f7d7d6", "#942539", "#ca354c"),
  makeEventFrame("christmas-red", "Christmas Red", "#a31f2b", "#fff7e9", "#efbd96"),
  makeEventFrame("christmas-ribbon", "Christmas Ribbon", "#fff3e6", "#962634", "#bb3143"),
  makeEventFrame("new-year-lights", "New Year Lights", "#fff3e3", "#a5282d", "#a57936"),
];

export const boothFrames = [...frames, ...eventFrames];

export function frameById(id: string | null | undefined) {
  return boothFrames.find((frame) => frame.id === id);
}
