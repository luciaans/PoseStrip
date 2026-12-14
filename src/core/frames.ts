import { z } from "zod";
import f1Layout from "./f1-layout.json";

const dimension = z.number().int().min(160).max(3600);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const frameAsset = z.string().regex(/^\/frames\/[a-z0-9/-]+-v[1-9]\d*\.png$/);
const slotSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  w: z.number().finite().gt(0).max(1),
  h: z.number().finite().gt(0).max(1),
  rotate: z.number().finite().min(-45).max(45).optional(),
  photo: z.number().int().min(0).max(3).optional(),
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
  slots: z.array(slotSchema).min(1).max(8),
  paper: color,
  ink: color,
  accent: color,
  treatment: z.enum(["plain", "stars", "checker", "dots"]),
  stickers: z.array(stickerSchema).max(6).optional(),
  overlay: z.object({
    src: frameAsset,
    preview: z.string().regex(/^\/frames\/(?:events|originals|music|cats|movies)\/webp\/[a-z0-9-]+-v[1-9]\d*\.webp$/),
  }).strict().optional(),
}).strict().superRefine(({ canvas, slots, layout }, ctx) => {
  const counts = { "4-cut": 4, "3-cut": 3, "2×2": 4, Polaroid: 1 };
  if (canvas.width * canvas.height > 4_320_000) ctx.addIssue({ code: "custom", message: "Canvas exceeds the pixel budget" });
  const hasPhotoMap = slots.some((slot) => slot.photo !== undefined);
  if (hasPhotoMap) {
    const indices = slots.map((slot) => slot.photo);
    const validSet = indices.every((index): index is number => index !== undefined && index >= 0 && index < counts[layout])
      && new Set(indices).size === counts[layout];
    if (!validSet) ctx.addIssue({ code: "custom", message: "Mapped photo indices do not match the layout" });
  } else if (slots.length !== counts[layout]) {
    ctx.addIssue({ code: "custom", message: "Slot count does not match the layout" });
  }
  slots.forEach(({ x, y, w, h }, index) => {
    const overlaps = slots.slice(0, index).some((other) =>
      x < other.x + other.w && x + w > other.x && y < other.y + other.h && y + h > other.y);
    if (x + w > 1 || y + h > 1 || overlaps) {
      ctx.addIssue({ code: "custom", path: ["slots", index], message: "Slots must fit inside the frame without overlapping" });
    }
  });
});

export type Frame = z.infer<typeof frameSchema>;
type Slot = Frame["slots"][number];

export function slotPhotoIndex(frame: Frame, slotIndex: number) {
  return frame.slots[slotIndex]?.photo ?? slotIndex;
}

export function framePhotoCount(frame: Frame) {
  return frame.slots.some((slot) => slot.photo !== undefined)
    ? Math.max(...frame.slots.map((slot, index) => slot.photo ?? index)) + 1
    : frame.slots.length;
}

function pxSlots(
  canvas: { width: number; height: number },
  items: { x: number; y: number; width: number; height: number; rotate?: number; photo?: number }[],
): Slot[] {
  return items.map(({ x, y, width, height, rotate, photo }) => ({
    x: x / canvas.width,
    y: y / canvas.height,
    w: width / canvas.width,
    h: height / canvas.height,
    ...(rotate ? { rotate } : {}),
    ...(photo !== undefined ? { photo } : {}),
  }));
}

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

// Every F1 Edition shares one layout, which `pnpm f1:new` also reads to cut its stickers.
type F1StickerRole = keyof typeof f1Layout.stickers;
type F1StickerOverrides = Partial<Record<F1StickerRole, Partial<{ x: number; y: number; w: number; h: number; rotate: number }>>>;

function makeF1Frame({ id, name, paper, ink = "#ffffff", accent, treatment = "checker", logo, stickerOverrides }: {
  id: string; name: string; paper: string; ink?: string; accent: string; treatment?: Frame["treatment"];
  logo?: { w: number; h: number }; // a name logo keeps the size it was set to
  stickerOverrides?: F1StickerOverrides;
}) {
  return frameSchema.parse({
    schemaVersion: 1, id, name, layout: "3-cut", canvas: f1Layout.canvas,
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper, ink, accent, treatment,
    stickers: Object.entries(f1Layout.stickers).map(([role, box]) => ({
      src: `/frames/${id}/${role}-v1.png`, ...box, ...stickerOverrides?.[role as F1StickerRole], ...(role === "logo" && logo),
    })),
  });
}
const f1Editions = [
  makeF1Frame({ id: "super-max", name: "Maxie #03", paper: "#121f45", ink: "#ffffff", accent: "#e10600", treatment: "checker", stickerOverrides: { extra: { x: 0.018, y: 0.235, w: 0.28, h: 0.14 } } }),
  makeF1Frame({ id: "russell-63", name: "Russell #63", paper: "#6ce7d3", ink: "#092b28", accent: "#007a73", treatment: "checker", logo: { w: 0.36, h: 0.105 } }),
  makeF1Frame({ id: "leclerc-16", name: "Leclerc #16", paper: "#c9141d", ink: "#ffffff", accent: "#fff200", treatment: "checker", logo: { w: 0.36, h: 0.105 }, stickerOverrides: { helmet: { x: 0.622, y: 0.48, w: 0.426, h: 0.17 } } }),
  makeF1Frame({ id: "hamilton-44", name: "Hamilton #44", paper: "#c9141d", ink: "#ffffff", accent: "#fff200", treatment: "checker", logo: { w: 0.36, h: 0.105 } }),
  makeF1Frame({ id: "piastri-81", name: "Piastri #81", paper: "#ff8000", ink: "#141416", accent: "#0090d0", treatment: "checker", logo: { w: 0.36, h: 0.105 } }),
  makeF1Frame({ id: "lando-04", name: "Lando #04", paper: "#ff8000", ink: "#141416", accent: "#0090d0", treatment: "checker", logo: { w: 0.38, h: 0.11 } }),
  makeF1Frame({ id: "kimi-12", name: "Kimi #12", paper: "#6ce7d3", ink: "#092b28", accent: "#007a73", treatment: "checker", logo: { w: 0.36, h: 0.105 }, stickerOverrides: { victory: { x: 0.482, y: 0.804, w: 0.55, h: 0.187 } } }),
  makeF1Frame({ id: "hadjar-06", name: "Hadjar #06", paper: "#121f45", accent: "#d4f21f", stickerOverrides: { victory: { x: 0.482, y: 0.804, w: 0.55, h: 0.187 } } }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "russappen-duo",
    name: "Russtappen",
    layout: "3-cut",
    canvas: f1Layout.canvas,
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#c0d8d4",
    ink: "#102b43",
    accent: "#00b9ae",
    treatment: "plain",
    stickers: [
      { src: "/frames/russappen-duo/logo-v1.png", x: 0.025, y: 0.012, w: 0.32, h: 0.1 },
      { src: "/frames/russappen-duo/polaroids-v1.png", x: 0.62, y: 0.008, w: 0.36, h: 0.16 },
      { src: "/frames/russappen-duo/helmets-v1.png", x: 0.01, y: 0.245, w: 0.34, h: 0.14 },
      { src: "/frames/russappen-duo/cars-v1.png", x: 0.65, y: 0.475, w: 0.34, h: 0.16 },
      { src: "/frames/russappen-duo/celebration-v1.png", x: 0.02, y: 0.72, w: 0.32, h: 0.15 },
      { src: "/frames/russappen-duo/drivers-v1.png", x: 0.4, y: 0.8, w: 0.59, h: 0.23 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "lando-oscar-duo",
    name: "Lando & Oscar",
    layout: "3-cut",
    canvas: f1Layout.canvas,
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#f2c89f",
    ink: "#18212a",
    accent: "#b5d900",
    treatment: "plain",
    stickers: [
      { src: "/frames/lando-oscar-duo/logo-v1.png", x: 0.02, y: 0.008, w: 0.34, h: 0.1 },
      { src: "/frames/lando-oscar-duo/polaroids-v1.png", x: 0.69, y: 0.005, w: 0.3, h: 0.17 },
      { src: "/frames/lando-oscar-duo/helmets-v1.png", x: 0.025, y: 0.25, w: 0.33, h: 0.14 },
      { src: "/frames/lando-oscar-duo/moment-v1.png", x: 0.75, y: 0.52, w: 0.24, h: 0.2 },
      { src: "/frames/lando-oscar-duo/ducks-v1.png", x: 0.015, y: 0.75, w: 0.3, h: 0.14 },
      { src: "/frames/lando-oscar-duo/drivers-v1.png", x: 0.46, y: 0.798, w: 0.53, h: 0.21 },
    ],
  }),
  // f1:new inserts new editions above this line
];

const noteCanvas = { width: 1000, height: 2500 };
const noteSlots = pxSlots(noteCanvas, [
  { x: 85, y: 113, width: 830, height: 637 },
  { x: 85, y: 800, width: 830, height: 637 },
  { x: 85, y: 1488, width: 830, height: 637 },
]);

function makeOriginalOverlay(
  id: string,
  name: string,
  layout: Frame["layout"],
  canvas: { width: number; height: number },
  slots: Slot[],
  paper: string,
  ink: string,
  accent: string,
  treatment: Frame["treatment"] = "plain",
) {
  return frameSchema.parse({
    schemaVersion: 1,
    id,
    name,
    layout,
    canvas,
    slots,
    paper,
    ink,
    accent,
    treatment,
    overlay: { src: `/frames/originals/${id}-v1.png`, preview: `/frames/originals/webp/${id}-v1.webp` },
  });
}

export const frames = [
  makeOriginalOverlay("dear-you-v2", "Dear You", "3-cut", noteCanvas, noteSlots, "#f4e6e5", "#4a2530", "#c9384f"),
  makeOriginalOverlay("midnight-bow-v2", "Midnight Ribbon", "3-cut", noteCanvas, noteSlots, "#211f25", "#f4efe6", "#c5a572"),
  makeOriginalOverlay("sunday-archive", "Sunday Archive", "3-cut", noteCanvas, noteSlots, "#d5c7af", "#31251e", "#8c6d46"),
  makeOriginalOverlay(
    "velvet-stars",
    "Velvet Stars",
    "Polaroid",
    { width: 1080, height: 1920 },
    pxSlots({ width: 1080, height: 1920 }, [{ x: 174, y: 636, width: 740, height: 570, rotate: -4 }]),
    "#391614",
    "#fff5df",
    "#e6c37a",
    "stars",
  ),
  makeOriginalOverlay(
    "instant-three",
    "Instant Three",
    "3-cut",
    { width: 1080, height: 1920 },
    pxSlots({ width: 1080, height: 1920 }, [
      { x: 232, y: 118, width: 590, height: 400, rotate: 6 },
      { x: 292, y: 700, width: 590, height: 400, rotate: -5 },
      { x: 210, y: 1294, width: 590, height: 400, rotate: 7 },
    ]),
    "#dfe8f6",
    "#1b2430",
    "#3563a2",
  ),
  makeOriginalOverlay(
    "midnight-bow",
    "Midnight Bow",
    "4-cut",
    { width: 1440, height: 2160 },
    pxSlots({ width: 1440, height: 2160 }, [
      { x: 55, y: 66, width: 640, height: 442, photo: 0 },
      { x: 745, y: 66, width: 640, height: 442, photo: 1 },
      { x: 55, y: 548, width: 640, height: 442, photo: 2 },
      { x: 745, y: 548, width: 640, height: 442, photo: 3 },
      { x: 55, y: 1030, width: 640, height: 442, photo: 3 },
      { x: 745, y: 1030, width: 640, height: 442, photo: 2 },
      { x: 55, y: 1512, width: 640, height: 442, photo: 1 },
      { x: 745, y: 1512, width: 640, height: 442, photo: 0 },
    ]),
    "#2c1621",
    "#f4efe6",
    "#d4a5b5",
  ),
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
      { src: "/frames/cat-club/cat-shades-v1.png", x: 0.03, y: 0.015, w: 0.24, h: 0.105, rotate: -3 },
      { src: "/frames/cat-club/cat-banana-v1.png", x: 0.7, y: 0.015, w: 0.27, h: 0.14, rotate: 3 },
      { src: "/frames/cat-club/cat-polite-v1.png", x: 0.03, y: 0.265, w: 0.22, h: 0.13, rotate: 3 },
      { src: "/frames/cat-club/cat-thumbsup-v1.png", x: 0.72, y: 0.515, w: 0.24, h: 0.135, rotate: -3 },
      { src: "/frames/cat-club/cat-knife-v1.png", x: 0.03, y: 0.755, w: 0.22, h: 0.115, rotate: -2 },
      { src: "/frames/cat-club/cat-tuxedo-v1.png", x: 0.62, y: 0.805, w: 0.32, h: 0.165, rotate: 1 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "evil-larry",
    name: "Evil Larry",
    layout: "3-cut",
    canvas: { width: 1000, height: 2500 },
    slots: [0.045, 0.32, 0.595].map((y) => ({ x: 0.085, y, w: 0.83, h: 0.255 })),
    paper: "#201b24",
    ink: "#f4efe6",
    accent: "#d34a55",
    treatment: "plain",
    stickers: [
      { src: "/frames/evil-larry/larry6-v1.png", x: 0.015, y: 0.008, w: 0.25, h: 0.12, rotate: -4 },
      { src: "/frames/evil-larry/larry5-v1.png", x: 0.74, y: 0.008, w: 0.24, h: 0.16, rotate: 5 },
      { src: "/frames/evil-larry/larry4-v1.png", x: 0.015, y: 0.255, w: 0.22, h: 0.15, rotate: -4 },
      { src: "/frames/evil-larry/larry3-v1.png", x: 0.75, y: 0.49, w: 0.23, h: 0.14, rotate: 5 },
      { src: "/frames/evil-larry/larry2-v1.png", x: 0.0, y: 0.69, w: 0.32, h: 0.218, rotate: -4 },
      { src: "/frames/evil-larry/larry1-v1.png", x: 0.625, y: 0.811, w: 0.37, h: 0.207, rotate: 2 },
    ],
  }),
  frameSchema.parse({
    schemaVersion: 1,
    id: "cat-loaf",
    name: "Bread Cat",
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
  makeFrame("sunday-grid", "Sunday Grid", "2×2", "#f4dc88", "#3a2822", "#9a502d", "checker"),
  makeFrame("match-point", "Match Point", "2×2", "#cbdca5", "#233723", "#517455", "dots"),
  makeFrame("instant-classic", "Instant Classic", "Polaroid", "#fbf0df", "#372624", "#c54732", "plain"),
  makeFrame("night-market", "Night Market", "Polaroid", "#7d3040", "#fff5df", "#f4ae82", "checker"),
  ...f1Editions,
];

const eventCanvas = { width: 1080, height: 2700 };
const eventSlots = [210, 979, 1748].map((y) => ({
  x: 54 / eventCanvas.width,
  y: y / eventCanvas.height,
  w: 972 / eventCanvas.width,
  h: 729 / eventCanvas.height,
}));

function makeEventFrame(
  id: string,
  name: string,
  paper: string,
  ink: string,
  accent: string,
  canvas: { width: number; height: number } = eventCanvas,
  slots: Slot[] = eventSlots,
) {
  return frameSchema.parse({
    schemaVersion: 1, id, name, layout: "3-cut", canvas, slots,
    paper, ink, accent, treatment: "stars",
    overlay: { src: `/frames/events/${id}-v1.png`, preview: `/frames/events/webp/${id}-v1.webp` },
  });
}

export const eventFrames = [
  makeEventFrame("2027-midnight", "2027 Midnight", "#b0444d", "#fff7e8", "#f3bc93", noteCanvas, noteSlots),
  makeEventFrame("christmas", "Christmas", "#21463d", "#fff7e8", "#d94f4f", noteCanvas, noteSlots),
  makeEventFrame("wrapped-with-love", "Wrapped with Love", "#f9dfdc", "#9b2231", "#c52f43"),
  makeEventFrame("merry-christmas", "Merry Christmas", "#f2e9d8", "#185034", "#a92735"),
  makeEventFrame("winter-village", "Winter Village", "#931e25", "#fff7e8", "#f3bc93"),
  makeEventFrame("dear-2027", "Dear 2027", "#f5ece3", "#8c2530", "#b44246"),
  makeEventFrame("christmas-gingham", "Christmas Gingham", "#f7d7d6", "#942539", "#ca354c"),
  makeEventFrame("christmas-red", "Christmas Red", "#a31f2b", "#fff7e9", "#efbd96"),
  makeEventFrame("christmas-ribbon", "Christmas Ribbon", "#fff3e6", "#962634", "#bb3143"),
  makeEventFrame("new-year-lights", "New Year Lights", "#fff3e3", "#a5282d", "#a57936"),
];

const musicCanvas = { width: 1000, height: 2500 };
const musicSlots = pxSlots(musicCanvas, [
  { x: 60, y: 150, width: 880, height: 580 },
  { x: 60, y: 750, width: 880, height: 580 },
  { x: 60, y: 1350, width: 880, height: 580 },
]);

function makeMusicFrame(id: string, name: string, paper: string, ink: string, accent: string) {
  return frameSchema.parse({
    schemaVersion: 1,
    id,
    name,
    layout: "3-cut",
    canvas: musicCanvas,
    slots: musicSlots,
    paper,
    ink,
    accent,
    treatment: "plain",
    overlay: { src: `/frames/music/${id}-v1.png`, preview: `/frames/music/webp/${id}-v1.webp` },
  });
}

export const musicFrames = [
  makeMusicFrame("stuck-lany", "Stuck - LANY", "#246891", "#ffffff", "#a9d4ef"),
  makeMusicFrame("miss-me-keshi", "MISS ME - keshi", "#efefef", "#1c1c1e", "#6e6e73"),
  makeMusicFrame("about-you-the-1975", "About You - The 1975", "#383838", "#f4f4f5", "#a1a1aa"),
  makeMusicFrame("seasons-wave-to-earth", "seasons - wave to earth", "#d9edff", "#1b2c3d", "#4c8bc2"),
  makeMusicFrame("backburner-niki", "Backburner - NIKI", "#dcc8b8", "#31251e", "#8c6d46"),
  makeMusicFrame("dance-with-me-bruno-mars", "Dance With Me - Bruno Mars", "#97580e", "#fff5df", "#f3bc93"),
  makeMusicFrame("a-sorrowful-reunion-reality-club", "A Sorrowful Reunion - Reality Club", "#640009", "#fff5df", "#d94f4f"),
  makeMusicFrame("i-wanna-be-yours-arctic-monkeys", "I Wanna Be Yours - Arctic Monkeys", "#111b1d", "#f4f4f5", "#6ea8b3"),
];

const catCanvas = { width: 1000, height: 2500 };
const catSlots = pxSlots(catCanvas, [
  { x: 74, y: 132, width: 852, height: 633 },
  { x: 74, y: 821, width: 852, height: 633 },
  { x: 74, y: 1510, width: 852, height: 633 },
]);

function makeCatOverlayFrame(id: string, name: string, paper: string, ink: string, accent: string) {
  return frameSchema.parse({
    schemaVersion: 1,
    id,
    name,
    layout: "3-cut",
    canvas: catCanvas,
    slots: catSlots,
    paper,
    ink,
    accent,
    treatment: "dots",
    overlay: { src: `/frames/cats/${id}-v1.png`, preview: `/frames/cats/webp/${id}-v1.webp` },
  });
}

export const catOverlayFrames = [
  makeCatOverlayFrame("velvet-paws", "Velvet Paws", "#010101", "#f4efe6", "#e6c37a"),
  makeCatOverlayFrame("snack-club", "Snack Club", "#fff9e8", "#4a2e1b", "#c47a3a"),
  makeCatOverlayFrame("neko-town", "Neko Town", "#193047", "#f4efe6", "#a9d4ef"),
  makeCatOverlayFrame("cat-pop", "Cat Pop", "#ffda44", "#1b2430", "#d85037"),
];

const movieCanvas = { width: 1000, height: 2500 };

function makeMovieFrame(
  id: string,
  name: string,
  slots: Slot[],
  paper: string,
  ink: string,
  accent: string,
) {
  return frameSchema.parse({
    schemaVersion: 1,
    id,
    name,
    layout: "3-cut",
    canvas: movieCanvas,
    slots,
    paper,
    ink,
    accent,
    treatment: "plain",
    overlay: { src: `/frames/movies/${id}-v1.png`, preview: `/frames/movies/webp/${id}-v1.webp` },
  });
}

export const movieFrames = [
  makeMovieFrame(
    "dune",
    "Dune",
    pxSlots(movieCanvas, [
      { x: 76, y: 140, width: 848, height: 622 },
      { x: 76, y: 827, width: 848, height: 622 },
      { x: 76, y: 1514, width: 848, height: 622 },
    ]),
    "#1d1c1c",
    "#f4efe6",
    "#d4a464",
  ),
  makeMovieFrame(
    "doctor-doom-dark",
    "Dr. Doom",
    pxSlots(movieCanvas, [
      { x: 74, y: 132, width: 852, height: 633 },
      { x: 74, y: 821, width: 852, height: 633 },
      { x: 74, y: 1510, width: 852, height: 633 },
    ]),
    "#141713",
    "#f4efe6",
    "#4d8b55",
  ),
];

export const boothFrames = [...frames, ...catOverlayFrames, ...musicFrames, ...movieFrames, ...eventFrames];

// Picker groups, in the order of the /frames/ page. Every sticker frame that is not F1 is a cat one.
export const frameCollections = [
  { value: "PoseStrip Originals", short: "Originals", items: frames.filter((frame) => !frame.stickers?.length) },
  { value: "Music", short: "Music", items: musicFrames },
  { value: "Movies", short: "Movies", items: movieFrames },
  { value: "F1 Editions", short: "F1", items: f1Editions },
  { value: "Cat Editions", short: "Cats", items: [...catOverlayFrames, ...frames.filter((frame) => frame.stickers?.length && !f1Editions.includes(frame))] },
  { value: "Christmas & New Year", short: "Christmas & New Year", items: eventFrames },
];

export function frameById(id: string | null | undefined) {
  return boothFrames.find((frame) => frame.id === id);
}
