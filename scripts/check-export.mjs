import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";

const root = "out";
const allowedPages = new Set(["booth", "business", "demo-qr", "frames", "privacy", "terms", "_not-found"]);
const texts = new Set([".html", ".txt", ".xml", ".js", ".css", ".json"]);
const blocked = [
  /SUPABASE_(?:SERVICE_ROLE_KEY|SECRET_KEYS|DB_URL)/,
  /TELEMETRY_(?:ALLOWED_ORIGINS|ACTIVE_CAMPAIGNS)/,
  /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/,
  /\bsb_secret_[A-Za-z0-9_-]{12,}/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bpostgres(?:ql)?:\/\/[^\s"'<>]+:[^\s"'<>]+@/,
];

function allowed(path) {
  const [top] = path.split("/");
  if (path.split("/").some((part) => part.startsWith(".")) || /\.(?:pem|key|env|map|md|sql|toml|lock|ya?ml)$/i.test(path)) return false;
  if (/^_next\/static\//.test(path)) return /\.(?:js|css|woff2|json)$/.test(path);
  if (top === "samples") return /^samples\/pose-[0-5](?:-120|-240)?\.webp$/.test(path);
  if (top === "frames" && path.endsWith(".webp")) return /^frames\/(?:events\/webp\/[a-z0-9-]+|sticker-previews\/[a-z0-9/-]+)-v[1-9]\d*\.webp$/.test(path);
  if (top === "frames" && path.endsWith(".png")) return /^frames\/[a-z0-9/-]+-v[1-9]\d*\.png$/.test(path);
  if (top === "mediapipe") return /^mediapipe\/(?:selfie_segmenter\.tflite|wasm\/vision_wasm(?:_nosimd)?_internal\.(?:js|wasm))$/.test(path);
  if (top === "brands") return /^brands\/[a-z0-9/-]+-v[1-9]\d*\.png$/.test(path);
  if (["_headers", "robots.txt", "sitemap.xml", "favicon.ico", "404.html", "404/index.html"].includes(path)) return true;
  const routeFile = /^(?:index\.(?:html|txt)|__next\.[A-Za-z0-9._-]+\.txt)$/;
  const parts = path.split("/");
  return parts.length === 1 ? routeFile.test(top)
    : parts.length === 2 && allowedPages.has(top) && routeFile.test(parts[1])
    || parts.length === 3 && allowedPages.has(top) && parts[1] === `__next.${top}` && parts[2] === "__PAGE__.txt";
}

let checked = 0;
async function audit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) { await audit(file); continue; }
    const path = relative(root, file).split(sep).join("/");
    if (!entry.isFile() || !allowed(path)) throw new Error(`Unexpected public export file: ${path}`);
    if (texts.has(extname(path)) || path === "_headers") {
      const content = await readFile(file, "utf8");
      if (blocked.some((pattern) => pattern.test(content))) throw new Error(`Possible server credential or configuration in ${path}`);
    }
    checked++;
  }
}

await audit(root);
if (!checked) throw new Error("Static export is empty");
console.log(`Audited ${checked} export files for unexpected artifacts and credential patterns.`);
