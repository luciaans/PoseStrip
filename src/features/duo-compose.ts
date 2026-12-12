// Draws the duo photo: the host's camera on the left, the guest's on the right.
const cell = 720;
const gap = 8;

// Fills one square cell from the middle of the video, mirrored like a selfie preview.
function fill(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, left: number) {
  const side = Math.min(video.videoWidth, video.videoHeight);
  ctx.save();
  ctx.translate(left + cell, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, cell, cell);
  ctx.restore();
}

// `right` is left out while only one camera is available.
export function drawDuo(target: HTMLCanvasElement, left: HTMLVideoElement, right?: HTMLVideoElement) {
  if (!left.videoWidth) return;
  const width = right?.videoWidth ? cell * 2 + gap : cell;
  if (target.width !== width || target.height !== cell) {
    target.width = width;
    target.height = cell;
  }
  const ctx = target.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, cell);
  fill(ctx, left, 0);
  if (right?.videoWidth) fill(ctx, right, cell + gap);
}
