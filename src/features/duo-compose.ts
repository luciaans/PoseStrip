// Draws the group photo: up to four cameras in one picture.
// The picture has the shape of a frame's photo slot, so it goes into the strip without being cropped again.
const height = 720;

export const maxPeople = 4;
export type Layout = "grid" | "columns" | "rows";
export type Cell = { x: number; y: number; w: number; h: number };

// Cells share whole pixel edges, so no seam shows between them. In a grid, a lonely last cell takes the whole row.
export function cells(count: number, layout: Layout, width: number, high: number): Cell[] {
  const columns = layout === "rows" ? 1 : layout === "columns" ? count : Math.min(count, 2);
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    const column = index % columns;
    const x = Math.round(column * width / inRow);
    const y = Math.round(row * high / rows);
    return { x, y, w: Math.round((column + 1) * width / inRow) - x, h: Math.round((row + 1) * high / rows) - y };
  });
}

export function swap<T>(list: T[], a: number, b: number) {
  const next = [...list];
  if (a in list && b in list) [next[a], next[b]] = [list[b], list[a]];
  return next;
}

// Fills one cell from the middle of the video, mirrored like a selfie preview.
function fill(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, cell: Cell) {
  const scale = Math.max(cell.w / video.videoWidth, cell.h / video.videoHeight);
  const w = cell.w / scale;
  const h = cell.h / scale;
  ctx.save();
  ctx.translate(cell.x + cell.w, cell.y);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, cell.w, cell.h);
  ctx.restore();
}

// `aspect` is width / height of the slot. `videos` are in picture order; one that has no frame yet leaves its cell white.
export function drawDuo(target: HTMLCanvasElement, aspect: number, videos: (HTMLVideoElement | null | undefined)[], layout: Layout) {
  const width = Math.round(height * aspect);
  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }
  const ctx = target.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  cells(videos.length, layout, width, height).forEach((cell, index) => {
    const video = videos[index];
    if (video?.videoWidth) fill(ctx, video, cell);
  });
}
