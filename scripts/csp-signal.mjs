// Shared sessions open a WebSocket to the signal server, so the exported CSP must allow its origin.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Same files and precedence as `next build`. Variables that are already set win.
for (const file of [".env.production.local", ".env.local", ".env.production", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const configured = process.env.NEXT_PUBLIC_SIGNAL_URL;
if (configured) {
  // src/features/room.ts decides which URLs are usable. An unusable one only adds a harmless source.
  const socket = new URL(configured).origin.replace(/^http/, "ws");
  const headers = readFileSync("out/_headers", "utf8");
  const next = headers.replace("connect-src 'self'", `connect-src 'self' ${socket}`);
  if (next === headers) throw new Error("connect-src not found in out/_headers");
  writeFileSync("out/_headers", next);
}
