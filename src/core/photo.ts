import { frameTreatmentSymbols, slotPhotoIndex, type Frame } from "./frames";

export type Filter = "Original" | "Mono" | "Sepia" | "Warm Film" | "Cool Fade";
export type Edit = { zoom: number; x: number; y: number; fit: "cover" | "contain"; mirror: boolean; filter: Filter };
export type Photo = { canvas: HTMLCanvasElement; edit: Edit };
export type ExportType = "image/png" | "image/jpeg";
export type Backdrop = "match" | "blur" | "confetti" | "stripes" | "checker" | "custom";
// The colors and image apply to the custom backdrop only. `color2` makes a gradient. An image covers both.
export type Story = { backdrop: Backdrop; color: string; color2?: string; image?: Photo };
export const defaultEdit: Edit = { zoom: 1, x: 0, y: 0, fit: "cover", mirror: false, filter: "Original" };

const inputPixels = 24_000_000;
const inputBytes = 15_000_000;

export function readImageHeader(buffer: ArrayBuffer) {
  const bytes = new DataView(buffer);
  if (bytes.byteLength >= 24 && bytes.getUint32(0) === 0x89504e47 && bytes.getUint32(4) === 0x0d0a1a0a
    && bytes.getUint32(8) === 13 && bytes.getUint32(12) === 0x49484452) {
    return { type: "image/png", width: bytes.getUint32(16), height: bytes.getUint32(20) };
  }
  if (bytes.byteLength >= 4 && bytes.getUint16(0) === 0xffd8) {
    for (let offset = 2; offset + 4 <= bytes.byteLength;) {
      if (bytes.getUint8(offset++) !== 0xff) break;
      while (offset < bytes.byteLength && bytes.getUint8(offset) === 0xff) offset++;
      if (offset + 3 > bytes.byteLength) break;
      const marker = bytes.getUint8(offset++);
      if (marker === 0xda || marker === 0xd9) break;
      const length = bytes.getUint16(offset);
      if (length < 2 || offset + length > bytes.byteLength) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 8) {
        return { type: "image/jpeg", width: bytes.getUint16(offset + 5), height: bytes.getUint16(offset + 3) };
      }
      offset += length;
    }
  }
  throw new Error("Choose a valid JPG or PNG photo. For HEIC, save a JPG copy first.");
}

function canvasAt(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The photo editor could not start. Try again in another browser.");
  return ctx;
}

export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

export function createPhoto(source: CanvasImageSource, width: number, height: number, mirror = false): Photo {
  if (!width || !height || width * height > inputPixels) {
    throw new Error("This photo is too large. Choose one under 24 megapixels.");
  }
  const scale = Math.min(1, 2000 / Math.max(width, height));
  const canvas = canvasAt(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  try {
    context(canvas).drawImage(source, 0, 0, canvas.width, canvas.height);
    return { canvas, edit: { ...defaultEdit, mirror } };
  } catch (error) {
    releaseCanvas(canvas);
    throw error;
  }
}

export async function decodePhoto(file: File) {
  if (!file.size || file.size > inputBytes) throw new Error("Choose a JPG or PNG photo under 15 MB.");
  const header = readImageHeader(await file.arrayBuffer());
  if (!header.width || !header.height || header.width * header.height > inputPixels) {
    throw new Error("Choose a photo under 24 megapixels.");
  }
  const normalizedType = file.type === header.type ? file : new Blob([file], { type: header.type });
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(normalizedType, { imageOrientation: "from-image" }).catch(() => null);
    if (bitmap) {
      try { return createPhoto(bitmap, bitmap.width, bitmap.height); }
      finally { bitmap.close(); }
    }
  }
  const url = URL.createObjectURL(normalizedType);
  try {
    const photo = new Image();
    await new Promise<void>((resolve, reject) => {
      photo.onload = () => resolve();
      photo.onerror = () => reject(new Error("This photo could not be opened. Try a different JPG or PNG."));
      photo.src = url;
    });
    return createPhoto(photo, photo.naturalWidth, photo.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function photoPlacement(sourceWidth: number, sourceHeight: number, width: number, height: number, edit: Edit) {
  const scale = (edit.fit === "cover" ? Math.max : Math.min)(width / sourceWidth, height / sourceHeight) * edit.zoom;
  const w = sourceWidth * scale;
  const h = sourceHeight * scale;
  return { w, h, x: (width - w) / 2 + edit.x * Math.abs(width - w) / 2, y: (height - h) / 2 + edit.y * Math.abs(height - h) / 2 };
}

function applyFilter(ctx: CanvasRenderingContext2D, width: number, height: number, filter: Filter) {
  // Canvas 2D filter support varies on Safari. Apply the color transform directly.
  const pixels = ctx.getImageData(0, 0, width, height);
  const data = pixels.data;
  for (let index = 0; index < data.length; index += 4) {
    const r = data[index];
    const g = data[index + 1];
    const b = data[index + 2];
    if (filter === "Mono") {
      data[index] = data[index + 1] = data[index + 2] = .2126 * r + .7152 * g + .0722 * b;
    } else if (filter === "Sepia") {
      data[index] = .393 * r + .769 * g + .189 * b;
      data[index + 1] = .349 * r + .686 * g + .168 * b;
      data[index + 2] = .272 * r + .534 * g + .131 * b;
    } else if (filter === "Warm Film") {
      data[index] = Math.min(255, r * 1.07 + 12);
      data[index + 1] = Math.min(255, g * 1.01 + 6);
      data[index + 2] = Math.min(255, b * 0.88 + 4);
    } else {
      data[index] = Math.min(255, r * 0.92 + 12);
      data[index + 1] = Math.min(255, g * 0.99 + 14);
      data[index + 2] = Math.min(255, b * 1.09 + 18);
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

export function drawPhoto(ctx: CanvasRenderingContext2D, photo: Photo, left: number, top: number, width: number, height: number) {
  const { canvas, edit } = photo;
  const { x, y, w, h } = photoPlacement(canvas.width, canvas.height, width, height, edit);
  // Filter the photo on a transparent layer before compositing it onto the slot.
  const layer = edit.filter === "Original" ? null : canvasAt(width, height);
  try {
    const target = layer ? context(layer) : ctx;
    target.save();
    try {
      if (!layer) target.translate(left, top);
      target.beginPath();
      target.rect(0, 0, width, height);
      target.clip();
      if (edit.mirror) {
        target.translate(width, 0);
        target.scale(-1, 1);
      }
      target.drawImage(canvas, x, y, w, h);
    } finally {
      target.restore();
    }
    if (layer) {
      applyFilter(target, width, height, edit.filter);
      ctx.drawImage(layer, left, top);
    }
  } finally {
    if (layer) releaseCanvas(layer);
  }
}

const assetCache = new Map<string, Promise<HTMLImageElement>>();

function loadAsset(src: string) {
  let pending = assetCache.get(src);
  if (!pending) {
    pending = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => {
        assetCache.delete(src);
        reject(new Error(`Could not load frame asset: ${src}`));
      };
      image.src = src;
    });
    assetCache.set(src, pending);
  }
  return pending;
}

export async function loadFrameAssets(frame: Frame): Promise<ReadonlyMap<string, HTMLImageElement>> {
  const sources = frame.stickers?.map((sticker) => sticker.src) ?? [];
  if (frame.overlay) sources.push(frame.overlay.src);
  const unique = [...new Set(sources)];
  const loaded = await Promise.all(unique.map(async (src) => [src, await loadAsset(src)] as const));
  return new Map(loaded);
}

export function renderStrip(
  canvas: HTMLCanvasElement,
  frame: Frame,
  photos: readonly (Photo | null)[],
  scale: number,
  assets?: ReadonlyMap<string, HTMLImageElement>,
  emptySlot = "#d7cec3",
) {
  canvas.width = Math.round(frame.canvas.width * scale);
  canvas.height = Math.round(frame.canvas.height * scale);
  const { width, height } = canvas;
  const ctx = context(canvas);
  ctx.fillStyle = frame.paper;
  ctx.fillRect(0, 0, width, height);
  frame.slots.forEach(({ x, y, w, h, rotate }, index) => {
    const left = Math.round(x * width);
    const top = Math.round(y * height);
    const slotW = Math.round(w * width);
    const slotH = Math.round(h * height);
    const photo = photos[slotPhotoIndex(frame, index)];
    const fill = photo ? "#ffffff" : emptySlot;
    if (rotate) {
      const bleed = Math.max(1, Math.ceil(2 * scale));
      ctx.save();
      ctx.translate(left + slotW / 2, top + slotH / 2);
      ctx.rotate((rotate * Math.PI) / 180);
      ctx.fillStyle = fill;
      ctx.fillRect(-slotW / 2 - bleed, -slotH / 2 - bleed, slotW + bleed * 2, slotH + bleed * 2);
      if (photo) drawPhoto(ctx, photo, -slotW / 2 - bleed, -slotH / 2 - bleed, slotW + bleed * 2, slotH + bleed * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = fill;
      ctx.fillRect(left, top, slotW, slotH);
      if (photo) drawPhoto(ctx, photo, left, top, slotW, slotH);
    }
  });
  if (frame.overlay) {
    const overlay = assets?.get(frame.overlay.src);
    if (!overlay) throw new Error("Frame artwork is unavailable.");
    ctx.drawImage(overlay, 0, 0, width, height);
    return;
  }
  const afterSlots = Math.max(...frame.slots.map(({ y, h }) => y + h));
  const hasStickers = Boolean(frame.stickers?.length);
  const footerY = height * (afterSlots + (1 - afterSlots) * (hasStickers ? .56 : .53));
  ctx.fillStyle = frame.ink;
  ctx.textBaseline = "middle";
  if (hasStickers) {
    ctx.textAlign = "left";
    ctx.font = `bold ${Math.max(10, width * .056)}px Georgia, serif`;
    ctx.fillText("PoseStrip", width * .085, footerY, width * .42);
  } else {
    ctx.textAlign = "center";
    ctx.font = `bold ${Math.max(9, width * .065)}px Georgia, serif`;
    ctx.fillText("PoseStrip", width * .5, footerY, width * .57);
    const symbol = frameTreatmentSymbols[frame.treatment];
    ctx.fillStyle = frame.accent;
    for (const side of [.15, .85]) ctx.fillText(symbol, width * side, footerY);
  }

  for (const sticker of frame.stickers ?? []) {
    const image = assets?.get(sticker.src);
    if (!image?.naturalWidth || !image.naturalHeight) continue;
    const boxX = sticker.x * width;
    const boxY = sticker.y * height;
    const boxW = sticker.w * width;
    const boxH = sticker.h * height;
    const fit = Math.min(boxW / image.naturalWidth, boxH / image.naturalHeight);
    const drawW = image.naturalWidth * fit;
    const drawH = image.naturalHeight * fit;
    ctx.save();
    ctx.translate(boxX + boxW / 2, boxY + boxH / 2);
    if (sticker.rotate) ctx.rotate((sticker.rotate * Math.PI) / 180);
    ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }
}

// Fills the Story with a blurred copy of `source`, then releases it.
// Repeated halving then doubling blurs smoothly. Canvas filter support varies on Safari.
function drawSoftened(ctx: CanvasRenderingContext2D, source: HTMLCanvasElement, passes = 1) {
  let soft = source;
  for (const width of [216, 108, 54, 27, 54, 108, 216, 432]) {
    const next = canvasAt(width, width * 16 / 9);
    context(next).drawImage(soft, 0, 0, next.width, next.height);
    releaseCanvas(soft);
    soft = next;
  }
  for (let pass = 0; pass < passes; pass++) ctx.drawImage(soft, 0, 0, 1080, 1920);
  releaseCanvas(soft);
}

// 9:16 Instagram Story. Instagram covers the top and bottom with its own controls,
// so the strip stays inside the middle 1520 of 1920 units.
export function renderStory(
  canvas: HTMLCanvasElement,
  frame: Frame,
  photos: readonly (Photo | null)[],
  scale: number,
  { backdrop, color, color2, image }: Story,
  assets?: ReadonlyMap<string, HTMLImageElement>,
) {
  canvas.width = Math.round(1080 * scale);
  canvas.height = Math.round(1920 * scale);
  const ctx = context(canvas);
  ctx.scale(scale, scale);
  ctx.fillStyle = backdrop === "custom" ? color : frame.paper;
  ctx.fillRect(0, 0, 1080, 1920);

  if (backdrop === "custom" && color2) {
    const gradient = ctx.createLinearGradient(0, 0, 1080, 1920);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color2);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1080, 1920);
  }
  if (backdrop === "custom" && image) drawPhoto(ctx, image, 0, 0, 1080, 1920);
  const first = photos.find((photo) => photo);
  if (backdrop === "blur" && first) {
    const soft = canvasAt(432, 768);
    drawPhoto(context(soft), first, 0, 0, 432, 768);
    drawSoftened(ctx, soft);
    ctx.fillStyle = "#00000040";
    ctx.fillRect(0, 0, 1080, 1920);
  }
  if (backdrop === "stripes") {
    ctx.save();
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = frame.accent;
    for (let x = -1400; x < 800; x += 180) ctx.fillRect(x, 0, 90, 2400);
    ctx.restore();
  }
  if (backdrop === "checker") {
    ctx.fillStyle = frame.accent;
    for (let row = 0; row < 16; row++) {
      for (let column = row % 2; column < 9; column += 2) ctx.fillRect(column * 120, row * 120, 120, 120);
    }
  }
  if (backdrop === "confetti") {
    const colors = [frame.accent, frame.ink, "#f4dc88", "#3563a2", "#f4aab6"];
    // Fixed multipliers scatter the pieces the same way on every render, so the preview matches the export.
    for (let index = 0; index < 170; index++) {
      ctx.save();
      ctx.translate((index * 367) % 1080, (index * 733) % 1920);
      ctx.rotate(index * 1.3);
      ctx.fillStyle = colors[index % colors.length];
      ctx.fillRect(-14, -6, 28, 12);
      ctx.restore();
    }
  }
  const fit = Math.min(860 / frame.canvas.width, 1520 / frame.canvas.height);
  const width = frame.canvas.width * fit;
  const height = frame.canvas.height * fit;
  // Everything here comes from the frame itself, so a new frame needs no extra work.
  if (backdrop === "match") {
    const artwork = frame.overlay && assets?.get(frame.overlay.src);
    if (artwork) {
      const soft = canvasAt(432, 768);
      context(soft).drawImage(artwork, 0, 0, 432, 768);
      // The photo slots are transparent, so stacking the blur lets the artwork colors fill them over the paper.
      drawSoftened(ctx, soft, 4);
    } else {
      ctx.fillStyle = frame.accent;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const symbol = frameTreatmentSymbols[frame.treatment];
      for (let row = 0; row < 14; row++) {
        for (let column = 0; column < 7; column++) {
          ctx.font = `${(row + column) % 3 ? 34 : 56}px Georgia, serif`;
          ctx.fillText(symbol, column * 170 + (row % 2 ? 115 : 30), row * 145 + 40);
        }
      }
    }
    // Two blank prints of the same frame, fanned out behind the strip.
    const print = canvasAt(1, 1);
    try {
      renderStrip(print, frame, [], fit * scale, assets, artwork ? frame.paper : `${frame.accent}40`);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(540 + side * 390, 960 + side * 130);
        ctx.rotate(side * .16);
        ctx.shadowColor = "#00000059";
        ctx.shadowBlur = 40 * scale;
        ctx.drawImage(print, -width / 2, -height / 2, width, height);
        ctx.restore();
      }
    } finally {
      releaseCanvas(print);
    }
    // The shade keeps the strip with the photos in front.
    ctx.fillStyle = "#00000033";
    ctx.fillRect(0, 0, 1080, 1920);
  }

  const strip = canvasAt(1, 1);
  try {
    renderStrip(strip, frame, photos, fit * scale, assets);
    ctx.shadowColor = "#00000066";
    ctx.shadowBlur = 48 * scale;
    ctx.shadowOffsetY = 20 * scale;
    ctx.drawImage(strip, (1080 - width) / 2, (1920 - height) / 2, width, height);
  } finally {
    releaseCanvas(strip);
  }
}

export async function exportStrip(frame: Frame, photos: readonly (Photo | null)[], format: ExportType, lowerResolution: boolean, story?: Story) {
  const assets = await loadFrameAssets(frame);
  const canvas = canvasAt(1, 1);
  try {
    const scale = lowerResolution ? 2 / 3 : 1;
    if (story) renderStory(canvas, frame, photos, scale, story, assets);
    else renderStrip(canvas, frame, photos, scale, assets);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob?.type === format) resolve(blob);
        else reject(new Error("Could not create this file. Try again or use a smaller file."));
      }, format, .92);
    });
  } finally {
    releaseCanvas(canvas);
  }
}
