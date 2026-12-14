import { glob, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import sharp from "sharp";

const frames = resolve(import.meta.dirname, "../public/frames");
let count = 0;

for await (const file of glob("**/*-v*.png", { cwd: frames, exclude: ["events/**", "originals/**", "music/**", "cats/**", "movies/**", "f1/**", "sticker-previews/**"] })) {
  const destination = resolve(frames, "sticker-previews", file.replace(/\.png$/, ".webp"));
  await mkdir(dirname(destination), { recursive: true });
  await sharp(resolve(frames, file))
    .resize({ width: 384, height: 384, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(destination);
  count++;
}

console.log(`Prepared ${count} sticker previews.`);
