// Draws two cameras into one picture. Only the host runs this; masks never leave its browser.
import type { ImageSegmenter } from "@mediapipe/tasks-vision";

const maxSide = 1280;
// The model works at 256px, so a larger input only makes the mask slower to read.
const maskSide = 384;
// How far right of the middle the cut-out person stands, so they do not cover the other one.
const shift = 0.2;

export async function loadSegmenter(): Promise<ImageSegmenter> {
  const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  return ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: "/mediapipe/selfie_segmenter.tflite" },
    runningMode: "VIDEO",
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

// Person confidence to alpha, with a soft edge between `low` and `high`.
export function alpha(confidence: number, low = 0.35, high = 0.7) {
  const t = Math.min(1, Math.max(0, (confidence - low) / (high - low)));
  return Math.round(t * t * (3 - 2 * t) * 255);
}

function mirrored(ctx: CanvasRenderingContext2D, image: CanvasImageSource, left: number, top: number, width: number, height: number) {
  ctx.save();
  ctx.translate(left + width, top);
  ctx.scale(-1, 1);
  ctx.drawImage(image, 0, 0, width, height);
  ctx.restore();
}

export function createCompositor() {
  const input = document.createElement("canvas");
  const mask = document.createElement("canvas");
  const cut = document.createElement("canvas");
  let pixels: ImageData | undefined;
  let seen = -1;
  let source: HTMLVideoElement | undefined;

  function cutOut(video: HTMLVideoElement, segmenter: ImageSegmenter) {
    if (source === video && seen === video.currentTime) return;
    source = video;
    seen = video.currentTime;
    const scale = Math.min(1, maskSide / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    if (input.width !== width || input.height !== height) {
      input.width = mask.width = width;
      input.height = mask.height = height;
      pixels = undefined;
    }
    input.getContext("2d")!.drawImage(video, 0, 0, width, height);
    segmenter.segmentForVideo(input, performance.now(), (result) => {
      // The selfie model has one mask, the person. A two-class model lists the person last.
      const person = result.confidenceMasks?.at(-1);
      if (!person) return;
      const values = person.getAsFloat32Array();
      const ctx = mask.getContext("2d")!;
      pixels ??= ctx.createImageData(width, height);
      for (let i = 0; i < values.length; i++) pixels.data[i * 4 + 3] = alpha(values[i]);
      ctx.putImageData(pixels, 0, 0);
    });
    cut.width = video.videoWidth;
    cut.height = video.videoHeight;
    const ctx = cut.getContext("2d")!;
    ctx.drawImage(video, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    // Scaling the small mask up softens the edge. The blur helps where the browser supports it.
    ctx.filter = "blur(2px)";
    // Drawn slightly larger, so the blur does not fade the edges of the picture.
    ctx.drawImage(mask, -4, -4, cut.width + 8, cut.height + 8);
  }

  // `front` is left out while only one camera is available.
  return function draw(target: HTMLCanvasElement, back: HTMLVideoElement, front?: HTMLVideoElement, segmenter?: ImageSegmenter) {
    if (!back.videoWidth) return;
    const scale = Math.min(1, maxSide / Math.max(back.videoWidth, back.videoHeight));
    const width = Math.round(back.videoWidth * scale);
    const height = Math.round(back.videoHeight * scale);
    if (target.width !== width || target.height !== height) {
      target.width = width;
      target.height = height;
    }
    const ctx = target.getContext("2d")!;
    mirrored(ctx, back, 0, 0, width, height);
    if (!front?.videoWidth || !segmenter) return;
    cutOut(front, segmenter);
    const frontWidth = height * (cut.width / cut.height);
    mirrored(ctx, cut, (width - frontWidth) / 2 + width * shift, 0, frontWidth, height);
  };
}
