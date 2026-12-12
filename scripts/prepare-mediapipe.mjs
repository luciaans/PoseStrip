// The WASM runtime is served from our own origin, so the CSP needs no third-party host.
// The model (public/mediapipe/selfie_segmenter.tflite) is committed.
import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const from = resolve(import.meta.dirname, "../node_modules/@mediapipe/tasks-vision/wasm");
const to = resolve(import.meta.dirname, "../public/mediapipe/wasm");
await mkdir(to, { recursive: true });
for (const name of ["vision_wasm_internal", "vision_wasm_nosimd_internal"]) {
  for (const extension of ["js", "wasm"]) {
    await copyFile(resolve(from, `${name}.${extension}`), resolve(to, `${name}.${extension}`)).catch((error) => {
      // Not every release ships the no-SIMD build.
      if (error.code !== "ENOENT" || !name.includes("nosimd")) throw error;
    });
  }
}
