// Adds an F1 Edition frame from six transparent PNG cutouts.
//
//   pnpm f1:new <id> "<Name>" --team "<Team>" --from <dir> [--paper #121f45] [--accent #d4f21f]
//
// <dir> holds one PNG per sticker role in src/core/f1-layout.json: logo, portrait, extra,
// helmet, driver and victory. Each is a cutout on a transparent background.
// Every sticker gets the same white die-cut outline, measured in frame pixels, so the
// outline looks equally thick whatever the size of the sticker. A logo may already have its
// own white edge, which is replaced.
// The script writes public/frames/<id>/, adds the frame to src/core/frames.ts and lists it
// under its team in src/app/frames/page.tsx. Review `git diff` afterwards.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildSticker, ROLE_RULES } from "./lib/f1-sticker.mjs";

const root = resolve(import.meta.dirname, "..");
const layout = JSON.parse(await readFile(resolve(root, "src/core/f1-layout.json"), "utf8"));
const roles = Object.keys(layout.stickers);
const MARKER = "  // f1:new inserts new editions above this line";
const quote = JSON.stringify;
const escapeRegExp = (text) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

function fail(message) {
  console.error(`f1:new: ${message}`);
  process.exit(1);
}

const { positionals: [id, name], values: { team, from, paper, accent } } = parseArgs({
  allowPositionals: true,
  options: {
    team: { type: "string" },
    from: { type: "string" },
    paper: { type: "string", default: "#121f45" },
    accent: { type: "string", default: "#d4f21f" },
  },
});
if (!id || !name || !team || !from) fail('usage: pnpm f1:new <id> "<Name>" --team "<Team>" --from <dir> [--paper #hex] [--accent #hex]');
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail("id must be lowercase letters, digits and dashes, like hadjar-06");
if (![paper, accent].every((value) => /^#[0-9a-f]{6}$/i.test(value))) fail("--paper and --accent must look like #121f45");
for (const role of roles) if (!existsSync(resolve(from, `${role}.png`))) fail(`missing ${resolve(from, `${role}.png`)}`);

// Reads a source file, applies an edit and keeps the file's line endings. Nothing is written until the returned function runs.
async function prepare(path, edit) {
  const raw = await readFile(path, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const text = edit(raw.replaceAll("\r\n", "\n"));
  return () => writeFile(path, text.replaceAll("\n", eol));
}
const replaceOnce = (text, pattern, replacement, label) => {
  if (!pattern.test(text)) fail(`${label} not found`);
  return text.replace(pattern, replacement);
};

const edits = [
  await prepare(resolve(root, "src/core/frames.ts"), (text) => {
    if (text.includes(quote(id))) fail(`${id} already exists in src/core/frames.ts`);
    return replaceOnce(text, new RegExp(`^${escapeRegExp(MARKER)}$`, "m"),
      `  makeF1Frame({ id: ${quote(id)}, name: ${quote(name)}, paper: ${quote(paper)}, accent: ${quote(accent)} }),\n${MARKER}`, "the f1:new marker in src/core/frames.ts");
  }),
  await prepare(resolve(root, "src/app/frames/page.tsx"), (text) => {
    text = replaceOnce(text, /^(const f1EditionIds = new Set\(\[.*)\]\);$/m, `$1, ${quote(id)}]);`, "f1EditionIds");
    const row = new RegExp(`^(  \\{ name: ${escapeRegExp(quote(team))}, ids: \\[.*?)(\\], comingSoon: \\[.*?\\] \\},)$`, "m");
    if (row.test(text)) text = text.replace(row, (_all, head, tail) => `${head}${head.endsWith("[") ? "" : ", "}${quote(id)}${tail}`);
    else {
      console.log(`new team "${team}" added at the end of the team list`);
      text = replaceOnce(text, /^(\]\.map\(\(\{ name, ids, comingSoon \}\) => \(\{)$/m,
        `  { name: ${quote(team)}, ids: [${quote(id)}], comingSoon: [] },\n$1`, "the team list");
    }
    // A placeholder card for this driver is replaced by the real frame.
    return text.replace(new RegExp(`\\{ id: ${escapeRegExp(quote(id))}, [^}]*\\},? ?`), "");
  }),
];

const folder = resolve(root, "public/frames", id);
await mkdir(folder, { recursive: true });
for (const role of roles) {
  const sticker = await buildSticker({
    file: resolve(from, `${role}.png`), box: layout.stickers[role], canvas: layout.canvas, outline: layout.outline, size: layout.sizes[role], ...ROLE_RULES[role],
  });
  await sticker.toFile(resolve(folder, `${role}-v1.png`));
  console.log(`wrote public/frames/${id}/${role}-v1.png`);
}
for (const write of edits) await write();
console.log(`\nDone. Run pnpm lint, pnpm typecheck and pnpm build, then check /frames/ and /booth/?frame=${id}.`);
