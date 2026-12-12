// Cuts one die-cut sticker for an F1 Edition frame. Used by `pnpm f1:new`.
import sharp from "sharp";

export const SCALE = 2; // sticker pixels per frame pixel, so the strip stays sharp when exported large
// A logo is a finished sticker and is only trimmed. A tall pose is cut near square so it fits the wide victory slot.
export const ROLE_RULES = { logo: { keep: true }, victory: { maxRatio: 1.1, anchor: "bottom" } };

const SOLID = 128; // alpha that counts as artwork when removing an old outline or trimming a fringe
const SHAPE = 40; // alpha that counts as part of the shape for the outline, so wisps of hair stay inside it
const CLOSE = 0.3; // how far, in outline widths, gaps are closed
const OPEN = 0.3; // how large, in outline widths, a bump must be to survive
const INFINITY = 1e12;

// Exact distance from every pixel to the nearest pixel where `set` is 1 (Felzenszwalb and Huttenlocher).
function distanceTo(set, width, height) {
  const field = new Float64Array(width * height);
  for (let i = 0; i < field.length; i++) field[i] = set[i] ? 0 : INFINITY;
  const length = Math.max(width, height);
  const source = new Float64Array(length), result = new Float64Array(length);
  const vertex = new Int32Array(length), border = new Float64Array(length + 1);
  const line = (count) => {
    let k = 0;
    vertex[0] = 0; border[0] = -INFINITY; border[1] = INFINITY;
    for (let q = 1; q < count; q++) {
      let cross;
      while (true) {
        cross = (source[q] + q * q - (source[vertex[k]] + vertex[k] * vertex[k])) / (2 * q - 2 * vertex[k]);
        if (cross <= border[k]) k--; else break;
      }
      k++; vertex[k] = q; border[k] = cross; border[k + 1] = INFINITY;
    }
    k = 0;
    for (let q = 0; q < count; q++) {
      while (border[k + 1] < q) k++;
      result[q] = (q - vertex[k]) ** 2 + source[vertex[k]];
    }
  };
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) source[y] = field[y * width + x];
    line(height);
    for (let y = 0; y < height; y++) field[y * width + x] = result[y];
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) source[x] = field[y * width + x];
    line(width);
    for (let x = 0; x < width; x++) field[y * width + x] = result[x];
  }
  return field.map(Math.sqrt);
}

const inverse = (mask) => mask.map((value) => 1 - value);
const clamp01 = (value) => Math.min(1, Math.max(0, value));
const alphaMask = (data, level) => {
  const mask = new Uint8Array(data.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > level ? 1 : 0;
  return mask;
};

function bounds(data, { width, height }, test) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!test(data, (y * width + x) * 4)) continue;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return right < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

const opaque = (data, i) => data[i + 3] > SOLID;
const white = (data, i, level = 235) => Math.min(data[i], data[i + 1], data[i + 2]) > level;
const FADED = 195; // an old outline is not always pure white where it blends into the artwork

// Width in pixels of the white edge a sticker already has: the median white run inward from its border.
function measureEdge(data, { width, height }) {
  const runs = [];
  for (let y = 0; y < height; y += 5) {
    for (const step of [1, -1]) {
      let x = step > 0 ? 0 : width - 1;
      while (x >= 0 && x < width && !opaque(data, (y * width + x) * 4)) x += step;
      let run = 0;
      while (x >= 0 && x < width && opaque(data, (y * width + x) * 4) && white(data, (y * width + x) * 4)) { run++; x += step; }
      if (run > 3 && run < 80) runs.push(run);
    }
  }
  runs.sort((a, b) => a - b);
  return runs.length ? runs[Math.floor(runs.length / 2)] : 0;
}

// Clears an old white outline, including its faint anti-aliased rim: white pixels that connect to the outside and lie within about one outline width of it.
// Only white pixels are touched, so coloured artwork is never cut, and artwork that runs off the image keeps its edge.
function removeOutline(data, { width, height }, thickness) {
  const wide = { width: width + 2, height: height + 2 }; // one transparent pixel all around
  const outside = new Uint8Array(wide.width * wide.height);
  for (let y = 0; y < wide.height; y++) for (let x = 0; x < wide.width; x++) {
    const inner = x > 0 && y > 0 && x <= width && y <= height;
    outside[y * wide.width + x] = inner && opaque(data, ((y - 1) * width + x - 1) * 4) ? 0 : 1;
  }
  const away = distanceTo(outside, wide.width, wide.height);
  const reach = thickness * 1.4 + 2;
  const index = (x, y) => (y + 1) * wide.width + x + 1;
  const ring = new Uint8Array(width * height);
  const queue = [];
  const candidate = (x, y) => x >= 0 && y >= 0 && x < width && y < height && !ring[y * width + x]
    && data[(y * width + x) * 4 + 3] > 0 && white(data, (y * width + x) * 4, FADED) && away[index(x, y)] <= reach;
  const take = (x, y) => { ring[y * width + x] = 1; queue.push(x, y); };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (candidate(x, y) && away[index(x, y)] <= 1.5) take(x, y);
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head], y = queue[head + 1];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (candidate(x + dx, y + dy)) take(x + dx, y + dy);
  }
  for (let p = 0; p < ring.length; p++) if (ring[p]) data[p * 4 + 3] = 0;
}

// The die-cut edge: the shape grown by `edge`, with narrow gaps closed and thin spikes rounded off, so it reads as one smooth cut.
// Returns coverage from 0 to 1 per pixel.
function smoothOutline(shape, width, height, edge) {
  const close = edge * CLOSE, open = edge * OPEN;
  const reach = distanceTo(shape, width, height);
  const grown = reach.map((gap) => (gap <= edge + close ? 1 : 0));
  const closed = distanceTo(inverse(grown), width, height).map((depth) => (depth >= close ? 1 : 0));
  const core = distanceTo(inverse(closed), width, height).map((depth) => (depth >= open ? 1 : 0));
  return distanceTo(core, width, height).map((gap) => clamp01(open - gap + 0.5));
}

// `keep` only trims the image. Otherwise `strip` is the white edge to remove first, in source pixels, or "auto" to measure it.
// The shape is then cut out, scaled to the `size` of its role, given a new outline and placed on a transparent canvas
// shaped like its box. `size` weighs both the painted area and the bounding area, so a thin pose and a round head look alike.
export async function buildSticker({ file, box, canvas, outline, strip = 0, maxRatio = 0, keep = false, size, anchor = "center" }) {
  if (keep) {
    const whole = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return sharp(whole.data, { raw: whole.info }).extract(bounds(whole.data, whole.info, (data, i) => data[i + 3] > 8)).png();
  }
  const source = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const remove = strip === "auto" ? measureEdge(source.data, source.info) : strip;
  if (remove) removeOutline(source.data, source.info, remove);
  const shape = bounds(source.data, source.info, opaque);
  if (!shape) throw new Error(`${file} has no opaque pixels. Use a PNG with a transparent background.`);
  if (maxRatio) shape.height = Math.min(shape.height, Math.round(shape.width * maxRatio));

  // The booth fits each image inside its box. An image shaped like the box therefore shows at exactly 1/SCALE,
  // which keeps the outline and the size of each role the same on every edition.
  let painted = 0;
  for (let y = shape.top; y < shape.top + shape.height; y++) {
    for (let x = shape.left; x < shape.left + shape.width; x++) if (opaque(source.data, (y * source.info.width + x) * 4)) painted++;
  }
  const boxW = box.w * canvas.width;
  const boxH = box.h * canvas.height;
  const fit = Math.min(
    (boxW - 2 * outline) / shape.width,
    (boxH - 2 * outline) / shape.height,
    Math.sqrt(size / Math.sqrt(painted * shape.width * shape.height)),
  );
  const width = Math.round(shape.width * fit * SCALE);
  const edge = outline * SCALE;
  const margin = edge + 8;
  const padded = await sharp(source.data, { raw: source.info }).extract(shape).resize({ width, kernel: "lanczos3" })
    .extend({ top: margin, bottom: margin, left: margin, right: margin, background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = padded.info;
  const pixels = w * h;

  // How much of each pixel is artwork. The edge is not trimmed, which would cut off loose strands of hair.
  const cover = new Float32Array(pixels);
  for (let i = 0; i < pixels; i++) cover[i] = padded.data[i * 4 + 3] / 255;

  // Outline: grow the shape by `edge`, close the narrow gaps between fingers and hair, then round off thin spikes.
  const die = smoothOutline(alphaMask(padded.data, SHAPE), w, h, edge);

  const out = Buffer.alloc(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(padded.data[i * 4 + c] * cover[i] + 255 * (1 - cover[i]));
    out[i * 4 + 3] = Math.round(255 * Math.max(die[i], cover[i]));
  }
  const crop = bounds(out, padded.info, (data, i) => data[i + 3] > 8);
  const cut = await sharp(out, { raw: { ...padded.info, channels: 4 } }).extract(crop).png().toBuffer();
  const boardW = Math.max(crop.width, Math.round(boxW * SCALE));
  const boardH = Math.max(crop.height, Math.round(boxH * SCALE));
  const left = Math.round((boardW - crop.width) / 2);
  const top = anchor === "bottom" ? boardH - crop.height : Math.round((boardH - crop.height) / 2);
  return sharp({ create: { width: boardW, height: boardH, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } })
    .composite([{ input: cut, left, top }]).png();
}
