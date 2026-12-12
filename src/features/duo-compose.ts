// Draws the duo photo: the host's camera on the left, the guest's on the right.
// The picture has the shape of a frame's photo slot, so it goes into the strip without being cropped again.
const height = 720;

// Fills one cell from the middle of the video, mirrored like a selfie preview.
function fill(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, left: number, width: number) {
  const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
  const w = width / scale;
  const h = height / scale;
  ctx.save();
  ctx.translate(left + width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, width, height);
  ctx.restore();
}

// `aspect` is width / height of the slot. `right` is left out while only one camera is available.
export function drawDuo(target: HTMLCanvasElement, aspect: number, left: HTMLVideoElement, right?: HTMLVideoElement) {
  if (!left.videoWidth) return;
  const width = Math.round(height * aspect);
  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }
  const ctx = target.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  if (!right?.videoWidth) return fill(ctx, left, 0, width);
  // Whole pixels, so no seam shows between the two halves.
  const half = Math.ceil(width / 2);
  fill(ctx, left, 0, half);
  fill(ctx, right, half, width - half);
}
