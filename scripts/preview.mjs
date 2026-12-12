import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { extname, resolve, sep } from "node:path";

const root = resolve("out");
const headersFile = await readFile(resolve(root, "_headers"), "utf8");
const headerRules = headersFile.trim().split(/\r?\n\s*\r?\n/).map((block) => {
  const [pattern, ...lines] = block.split(/\r?\n/);
  return [pattern.trim().replace(/\*$/, ""), Object.fromEntries(lines.map((line) => {
    const split = line.indexOf(":");
    return [line.slice(0, split).trim(), line.slice(split + 1).trim()];
  }))];
});
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".txt": "text/plain", ".xml": "application/xml", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".ico": "image/x-icon" };

createServer(async (req, res) => {
  let status = 200;
  let file;
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path === "/_headers" || path.includes("\0")) throw new Error("Invalid path");
    file = resolve(root, `.${path}`);
    if (file !== root && !file.startsWith(root + sep)) throw new Error("Invalid path");
    if ((await stat(file)).isDirectory()) {
      if (!path.endsWith("/")) {
        res.writeHead(308, { location: path + "/" + new URL(req.url, "http://localhost").search }).end();
        return;
      }
      file = resolve(file, "index.html");
    }
    if (!(await stat(file)).isFile()) throw new Error("Invalid file");
  } catch {
    status = 404;
    file = resolve(root, "404.html");
  }
  const headers = Object.assign({}, ...headerRules.filter(([prefix]) => path?.startsWith(prefix)).map(([, rule]) => rule));
  res.writeHead(status, { ...headers, "Content-Type": types[extname(file)] ?? "application/octet-stream" });
  if (req.method === "HEAD") res.end();
  else createReadStream(file).on("error", () => res.end()).pipe(res);
}).listen(Number(process.env.PREVIEW_PORT ?? 4173), "127.0.0.1", () => {
  process.stdout.write(`PoseStrip preview at http://127.0.0.1:${process.env.PREVIEW_PORT ?? 4173}/\n`);
});
