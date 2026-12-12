import { telemetrySchema } from "../_shared/telemetry.ts";

const limit = 4096;

export async function handleTelemetry(req: Request, options: {
  origins: ReadonlySet<string>;
  campaigns: ReadonlySet<string>;
  ingest: (event: ReturnType<typeof telemetrySchema.parse>, source: string) => Promise<"accepted" | "duplicate" | "limited">;
}) {
  const origin = req.headers.get("origin");
  if (!origin || !options.origins.has(origin)) return new Response(null, { status: 403 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  const respond = (status: number) => new Response(null, { status, headers });
  if (req.method === "OPTIONS") return respond(204);
  if (req.method !== "POST") return respond(405);
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return respond(415);
  if (Number(req.headers.get("content-length")) > limit) return respond(413);
  const reader = req.body?.getReader();
  if (!reader) return respond(400);
  const data = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > limit) {
        await reader.cancel();
        return respond(413);
      }
      data.set(value, length);
      length += value.byteLength;
    }
  } catch {
    return respond(400);
  } finally { reader.releaseLock(); }

  let payload: unknown;
  try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data.subarray(0, length))); }
  catch { return respond(400); }
  const event = telemetrySchema.safeParse(payload);
  if (!event.success || !options.campaigns.has(event.data.campaign_id)) return respond(400);
  try {
    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(forwarded));
    // Only a hash is sent to storage, never the address itself.
    const source = Array.from(new Uint8Array(digest).slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const outcome = await options.ingest(event.data, source);
    return respond(outcome === "limited" ? 429 : 204);
  } catch {
    return respond(503);
  }
}
