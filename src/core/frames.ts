import { z } from "zod";

const dimension = z.number().int().min(160).max(3600);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const slotSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  w: z.number().finite().gt(0).max(1),
  h: z.number().finite().gt(0).max(1),
}).strict();

const stickerSchema = z.object({
  src: z.string().regex(/^\/frames\/[a-z0-9/-]+-v[1-9]\d*\.png$/),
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
    paper: "#d9e8f5",
    ink: "#22384f",
    accent: "#c9384f",
    treatment: "stars",
    stickers: [
      { src: "/frames/cat-roses/cat-glasses-v1.png", x: 0.01, y: 0.008, w: 0.26, h: 0.115, rotate: -6 },
      { src: "/frames/cat-roses/cat-hug-v1.png", x: 0.71, y: 0.012, w: 0.28, h: 0.125, rotate: 5 },
      { src: "/frames/cat-roses/cat-heart-v1.png", x: 0.0, y: 0.24, w: 0.24, h: 0.165, rotate: 6 },
      { src: "/frames/cat-roses/cat-rose-v1.png", x: 0.7, y: 0.5, w: 0.3, h: 0.165, rotate: -7 },
      { src: "/frames/cat-roses/cat-bouquet-v1.png", x: 0.01, y: 0.805, w: 0.38, h: 0.19, rotate: -4 },
      { src: "/frames/cat-roses/cat-strawberry-v1.png", x: 0.72, y: 0.84, w: 0.27, h: 0.155, rotate: 6 },
    ],
  }),
  makeFrame("sunday-grid", "Sunday Grid", "2×2", "#f4dc88", "#3a2822", "#9a502d", "checker"),
  makeFrame("match-point", "Match Point", "2×2", "#cbdca5", "#233723", "#517455", "dots"),
  makeFrame("instant-classic", "Instant Classic", "Polaroid", "#fbf0df", "#372624", "#c54732", "plain"),
  makeFrame("night-market", "Night Market", "Polaroid", "#7d3040", "#fff5df", "#f4ae82", "checker"),
];

export function frameById(id: string | null | undefined) {
  return frames.find((frame) => frame.id === id);
}
