import { z } from "zod";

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
  layout: z.enum(["4-cut", "3-cut", "2-cut", "2×2", "Polaroid"]),
  canvas: z.object({ width: dimension, height: dimension }).strict(),
  slots: z.array(slotSchema).min(1).max(8),
  paper: color,
  ink: color,
  accent: color,
  treatment: z.enum(["plain", "stars", "checker", "dots"]),
  stickers: z.array(stickerSchema).max(6).optional(),
  overlay: z.object({
    src: frameAsset,
    preview: z.string().regex(/^\/frames\/(?:events|originals|music|cats|movies|f1)\/webp\/[a-z0-9-]+-v[1-9]\d*\.webp$/),
  }).strict().optional(),
}).strict().superRefine(({ canvas, slots, layout }, ctx) => {
  const counts = { "4-cut": 4, "3-cut": 3, "2-cut": 2, "2×2": 4, Polaroid: 1 };
  if (canvas.width * canvas.height > 4_800_000) ctx.addIssue({ code: "custom", message: "Canvas exceeds the pixel budget" });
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

const f1Canvas = { width: 1000, height: 2500 };
const f1RedBullSlots = pxSlots(f1Canvas, [
  { x: 50, y: 260, width: 900, height: 600 },
  { x: 50, y: 902, width: 900, height: 600 },
  { x: 50, y: 1544, width: 900, height: 600 },
]);
const f1MercedesSlots = pxSlots(f1Canvas, [
  { x: 154, y: 221, width: 784, height: 543 },
  { x: 64, y: 824, width: 874, height: 648 },
  { x: 154, y: 1532, width: 784, height: 549 },
]);
const f1FerrariSlots = pxSlots(f1Canvas, [
  { x: 67, y: 246, width: 866, height: 590 },
  { x: 67, y: 881, width: 866, height: 590 },
  { x: 67, y: 1516, width: 866, height: 590 },
]);
const f1MclarenSlots = pxSlots(f1Canvas, [
  { x: 51, y: 280, width: 815, height: 576 },
  { x: 134, y: 901, width: 815, height: 576 },
  { x: 51, y: 1522, width: 815, height: 576 },
]);
const f1RusstappenSlots = pxSlots(f1Canvas, [
  { x: 79, y: 219, width: 842, height: 561 },
  { x: 79, y: 835, width: 842, height: 561 },
  { x: 79, y: 1451, width: 842, height: 561 },
]);
const f1LandoOscarSlots = pxSlots(f1Canvas, [
  { x: 74, y: 230, width: 815, height: 566 },
  { x: 113, y: 895, width: 815, height: 566 },
  { x: 74, y: 1560, width: 815, height: 566 },
]);

function makeF1OverlayFrame(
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
    canvas: f1Canvas,
    slots,
    paper,
    ink,
    accent,
    treatment: "checker",
    overlay: { src: `/frames/f1/${id}-v1.png`, preview: `/frames/f1/webp/${id}-v1.webp` },
  });
}

export const f1Editions = [
  makeF1OverlayFrame("super-max", "Maxie #03", f1RedBullSlots, "#0649ca", "#ffffff", "#ea1d2d"),
  makeF1OverlayFrame("hadjar-06", "Hadjar #06", f1RedBullSlots, "#0649ca", "#ffffff", "#ea1d2d"),
  makeF1OverlayFrame("leclerc-16", "Leclerc #16", f1FerrariSlots, "#ce0619", "#fff7e7", "#f9d054"),
  makeF1OverlayFrame("hamilton-44", "Hamilton #44", f1FerrariSlots, "#ce0619", "#fff7e7", "#f9d054"),
  makeF1OverlayFrame("piastri-81", "Piastri #81", f1MclarenSlots, "#ff8000", "#18191b", "#00c8be"),
  makeF1OverlayFrame("lando-04", "Lando #04", f1MclarenSlots, "#ff8000", "#18191b", "#00c8be"),
  makeF1OverlayFrame("kimi-12", "Kimi #12", f1MercedesSlots, "#dae1e2", "#0a1114", "#00cfb5"),
  makeF1OverlayFrame("russell-63", "Russell #63", f1MercedesSlots, "#dae1e2", "#0a1114", "#00cfb5"),
  makeF1OverlayFrame("russappen-duo", "Russtappen", f1RusstappenSlots, "#deedfc", "#203864", "#b62d49"),
  makeF1OverlayFrame("lando-oscar-duo", "Lando & Oscar", f1LandoOscarSlots, "#fff1d8", "#35231e", "#c43f18"),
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

export const specialFrames = [
  makeOriginalOverlay(
    "studio-moonrise",
    "Moonrise",
    "4-cut",
    { width: 1200, height: 3600 },
    pxSlots({ width: 1200, height: 3600 }, [210, 1008, 1806, 2604].map((y) => ({ x: 80, y, width: 1040, height: 752 }))),
    "#cfc0e2",
    "#261c33",
    "#9f82cc",
    "stars",
  ),
  makeOriginalOverlay(
    "studio-cinema-pass",
    "Cinema Pass",
    "4-cut",
    { width: 1200, height: 3600 },
    pxSlots({ width: 1200, height: 3600 }, [298, 1036, 1774, 2512].map((y) => ({ x: 72, y, width: 1056, height: 700 }))),
    "#a4c2d1",
    "#162633",
    "#5489a6",
  ),
  makeOriginalOverlay(
    "studio-cherry-picnic",
    "Cherry Picnic",
    "3-cut",
    { width: 1200, height: 3000 },
    pxSlots({ width: 1200, height: 3000 }, [310, 1160, 2010].map((y) => ({ x: 98, y, width: 1004, height: 786 }))),
    "#e38982",
    "#4f171a",
    "#c93b42",
    "dots",
  ),
  makeOriginalOverlay(
    "studio-deep-groove",
    "Deep Groove",
    "3-cut",
    { width: 1200, height: 3000 },
    pxSlots({ width: 1200, height: 3000 }, [126, 940, 1754].map((y) => ({ x: 70, y, width: 1060, height: 780 }))),
    "#1a4e58",
    "#f4efe6",
    "#6ec1cc",
  ),
  makeOriginalOverlay(
    "the-good-times",
    "The Good Times",
    "3-cut",
    { width: 1000, height: 3000 },
    pxSlots({ width: 1000, height: 3000 }, [
      { x: 54, y: 500, width: 892, height: 630 },
      { x: 54, y: 1260, width: 892, height: 630 },
      { x: 54, y: 1930, width: 892, height: 630 },
    ]),
    "#ffffff",
    "#151515",
    "#151515",
  ),
  makeOriginalOverlay(
    "posestrip-airways",
    "PoseStrip Airways",
    "3-cut",
    { width: 1000, height: 3000 },
    pxSlots({ width: 1000, height: 3000 }, [
      { x: 162, y: 56, width: 792, height: 722 },
      { x: 162, y: 830, width: 792, height: 722 },
      { x: 162, y: 1604, width: 792, height: 722 },
    ]),
    "#4a78a8",
    "#101e31",
    "#11253d",
  ),
  makeOriginalOverlay("dear-you-v2", "Dear You", "3-cut", noteCanvas, noteSlots, "#f4e6e5", "#4a2530", "#c9384f"),
  makeOriginalOverlay("midnight-bow-v2", "Midnight Bow", "3-cut", noteCanvas, noteSlots, "#7a2238", "#f4efe6", "#c5a572"),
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
    "Midnight Ribbon",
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
];

const original4CutCanvas = { width: 1200, height: 3600 };
const original4CutSlots = pxSlots(original4CutCanvas, [102, 930, 1758, 2586].map((y) => ({ x: 78, y, width: 1044, height: 786 })));
const original3CutCanvas = { width: 1200, height: 3000 };
const original3CutSlots = pxSlots(original3CutCanvas, [102, 1000, 1898].map((y) => ({ x: 78, y, width: 1044, height: 850 })));
const original2x2Canvas = { width: 2000, height: 2000 };
const original2x2Slots = pxSlots(original2x2Canvas, [
  { x: 86, y: 88, width: 894, height: 826 },
  { x: 1020, y: 88, width: 894, height: 826 },
  { x: 86, y: 954, width: 894, height: 826 },
  { x: 1020, y: 954, width: 894, height: 826 },
]);
const originalPolaroidCanvas = { width: 2000, height: 2360 };
const originalPolaroidSlots = pxSlots(originalPolaroidCanvas, [{ x: 106, y: 106, width: 1788, height: 1922 }]);

export const frames = [
  makeOriginalOverlay("after-hours", "Midnight Strip", "4-cut", original4CutCanvas, original4CutSlots, "#211f2a", "#fff3e3", "#ff784a", "stars"),
  makeOriginalOverlay("paper-trail", "Vanilla Strip", "4-cut", original4CutCanvas, original4CutSlots, "#f5e9d2", "#31251e", "#d85037", "plain"),
  makeOriginalOverlay("cherry-pop", "Blush Strip", "3-cut", original3CutCanvas, original3CutSlots, "#fbc0cd", "#581d32", "#9b2744", "stars"),
  makeOriginalOverlay("blue-note", "Cobalt Strip", "3-cut", original3CutCanvas, original3CutSlots, "#3355a9", "#ffffff", "#a9d4ef", "dots"),
  makeOriginalOverlay("sunday-grid", "Butter Grid", "2×2", original2x2Canvas, original2x2Slots, "#fbd680", "#3a2822", "#9a502d", "checker"),
  makeOriginalOverlay("match-point", "Pistachio Grid", "2×2", original2x2Canvas, original2x2Slots, "#c3dbaa", "#233723", "#517455", "dots"),
  makeOriginalOverlay("instant-classic", "Ivory Instant", "Polaroid", originalPolaroidCanvas, originalPolaroidSlots, "#f8f6ef", "#372624", "#c54732", "plain"),
  makeOriginalOverlay("night-market", "Burgundy Instant", "Polaroid", originalPolaroidCanvas, originalPolaroidSlots, "#6e1e33", "#fff5df", "#f4ae82", "checker"),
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
  makeEventFrame(
    "meowy-christmas",
    "Meowy Christmas",
    "#fff6e4",
    "#154637",
    "#b69251",
    { width: 1000, height: 2500 },
    pxSlots({ width: 1000, height: 2500 }, [
      { x: 67, y: 140, width: 866, height: 620 },
      { x: 67, y: 825, width: 866, height: 620 },
      { x: 67, y: 1510, width: 866, height: 620 },
    ]),
  ),
  makeEventFrame(
    "midnight-meows",
    "Midnight Meows",
    "#291539",
    "#fff0ce",
    "#ecc479",
    { width: 1000, height: 3000 },
    pxSlots({ width: 1000, height: 3000 }, [
      { x: 62, y: 244, width: 876, height: 644 },
      { x: 62, y: 956, width: 876, height: 644 },
      { x: 62, y: 1668, width: 876, height: 644 },
    ]),
  ),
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

const catClassicSlots = pxSlots(catCanvas, [
  { x: 85, y: 113, width: 830, height: 638 },
  { x: 85, y: 800, width: 830, height: 638 },
  { x: 85, y: 1488, width: 830, height: 638 },
]);
const catLarrySlots = pxSlots(catCanvas, [
  { x: 74, y: 136, width: 852, height: 632 },
  { x: 74, y: 824, width: 852, height: 632 },
  { x: 74, y: 1512, width: 852, height: 632 },
]);

function makeCatOverlayFrame(
  id: string,
  name: string,
  paper: string,
  ink: string,
  accent: string,
  slots: Slot[] = catSlots,
  treatment: Frame["treatment"] = "dots",
) {
  return frameSchema.parse({
    schemaVersion: 1,
    id,
    name,
    layout: "3-cut",
    canvas: catCanvas,
    slots,
    paper,
    ink,
    accent,
    treatment,
    overlay: { src: `/frames/cats/${id}-v1.png`, preview: `/frames/cats/webp/${id}-v1.webp` },
  });
}

export const catOverlayFrames = [
  makeCatOverlayFrame("velvet-paws", "Velvet Paws", "#6e1824", "#f4efe6", "#e6c37a"),
  makeCatOverlayFrame("snack-club", "Snack Club", "#d9a46c", "#4a2e1b", "#c47a3a"),
  makeCatOverlayFrame("neko-town", "Neko Town", "#193047", "#f4efe6", "#a9d4ef"),
  makeCatOverlayFrame("cat-pop", "Cat Pop", "#ffda44", "#1b2430", "#d85037"),
  makeCatOverlayFrame("meow-bouquet", "Meow Bouquet", "#f9d8df", "#85203a", "#bd2647", catClassicSlots, "stars"),
  makeCatOverlayFrame("cat-club", "Cat Club", "#203c95", "#fff5d9", "#ffe05a", catClassicSlots, "dots"),
  makeCatOverlayFrame("evil-larry", "Evil Larry", "#37234b", "#fff9e8", "#e2ec62", catLarrySlots, "plain"),
  makeCatOverlayFrame("cat-loaf", "Bread Cat", "#ffdf92", "#6a331d", "#b75b23", catClassicSlots, "dots"),
];

const movieCanvas = { width: 1000, height: 2500 };

function makeMovieFrame(
  id: string,
  name: string,
  slots: Slot[],
  paper: string,
  ink: string,
  accent: string,
  layout: Frame["layout"] = "3-cut",
  canvas: { width: number; height: number } = movieCanvas,
  version = 1,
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
    treatment: "plain",
    overlay: { src: `/frames/movies/${id}-v${version}.png`, preview: `/frames/movies/webp/${id}-v${version}.webp` },
  });
}

export const duneBundleFrames = [
  makeMovieFrame(
    "dune-part-three-sundown",
    "Sundown",
    pxSlots({ width: 1000, height: 2860 }, [
      { x: 58, y: 99, width: 884, height: 597 },
      { x: 58, y: 750, width: 884, height: 597 },
      { x: 58, y: 1401, width: 884, height: 597 },
    ]),
    "#b86b2d",
    "#f4efe6",
    "#d4a464",
    "3-cut",
    { width: 1000, height: 2860 },
  ),
  makeMovieFrame(
    "dune-part-three-mirage",
    "Mirage",
    pxSlots({ width: 1200, height: 1800 }, [
      { x: 56, y: 110, width: 1088, height: 680 },
      { x: 56, y: 830, width: 530, height: 433 },
      { x: 614, y: 830, width: 530, height: 433 },
    ]),
    "#d4a259",
    "#3b231e",
    "#c97a3a",
    "3-cut",
    { width: 1200, height: 1800 },
  ),
  makeMovieFrame(
    "dune-part-three-throne",
    "Paul & Alia",
    pxSlots(movieCanvas, [
      { x: 64, y: 206, width: 872, height: 691 },
      { x: 64, y: 1650, width: 872, height: 691 },
    ]),
    "#1b5e58",
    "#f4efe6",
    "#d4a464",
    "2-cut",
    movieCanvas,
  ),
  makeMovieFrame(
    "dune-arrakis",
    "Arrakis",
    pxSlots(movieCanvas, [
      { x: 52, y: 205, width: 896, height: 606 },
      { x: 52, y: 837, width: 896, height: 606 },
      { x: 52, y: 1469, width: 896, height: 606 },
    ]),
    "#946a45",
    "#f4efe6",
    "#d4a464",
  ),
];

export const doomsdayBundleFrames = [
  makeMovieFrame(
    "doomsday-archive-35",
    "The Iron Throne",
    pxSlots({ width: 1000, height: 3000 }, [
      { x: 96, y: 108, width: 808, height: 594 },
      { x: 96, y: 751, width: 808, height: 594 },
      { x: 96, y: 1394, width: 808, height: 594 },
      { x: 96, y: 2037, width: 808, height: 594 },
    ]),
    "#256649",
    "#f4efe6",
    "#58b07b",
    "4-cut",
    { width: 1000, height: 3000 },
    2,
  ),
  makeMovieFrame(
    "doomsday-relic-lines",
    "Hall of Doom",
    pxSlots({ width: 1000, height: 2210 }, [
      { x: 66, y: 80, width: 868, height: 700 },
      { x: 66, y: 866, width: 868, height: 734 },
    ]),
    "#785226",
    "#f4efe6",
    "#c99e56",
    "2-cut",
    { width: 1000, height: 2210 },
    2,
  ),
  makeMovieFrame(
    "doomsday-silhouette-mist",
    "Shadowfall",
    pxSlots({ width: 1000, height: 2815 }, [
      { x: 56, y: 112, width: 888, height: 704 },
      { x: 56, y: 866, width: 888, height: 704 },
    ]),
    "#5c9c82",
    "#f4efe6",
    "#cbb378",
    "2-cut",
    { width: 1000, height: 2815 },
    2,
  ),
  makeMovieFrame(
    "doctor-doom-emerald",
    "Dr. Doom Comic",
    pxSlots(movieCanvas, [
      { x: 74, y: 132, width: 852, height: 633 },
      { x: 74, y: 821, width: 852, height: 633 },
      { x: 74, y: 1510, width: 852, height: 633 },
    ]),
    "#135030",
    "#f4efe6",
    "#4d8b55",
  ),
];

export const boothFrames = [...frames, ...specialFrames, ...f1Editions, ...catOverlayFrames, ...musicFrames, ...duneBundleFrames, ...doomsdayBundleFrames, ...eventFrames];

// Picker groups, in the order of the /frames/ page.
export const frameCollections = [
  { value: "PoseStrip Originals", short: "Originals", items: frames },
  { value: "PoseStrip Special Editions", short: "Special", items: specialFrames },
  { value: "Music", short: "Music", items: musicFrames },
  { value: "Dune: Part Three", short: "Dune: Part Three", items: duneBundleFrames },
  { value: "Avengers: Doomsday", short: "Avengers: Doomsday", items: doomsdayBundleFrames },
  { value: "F1 Editions", short: "F1", items: f1Editions },
  { value: "Cat Editions", short: "Cats", items: catOverlayFrames },
  { value: "Christmas & New Year", short: "Christmas & New Year", items: eventFrames },
];

export function frameById(id: string | null | undefined) {
  return boothFrames.find((frame) => frame.id === id);
}
