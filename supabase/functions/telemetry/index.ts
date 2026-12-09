import { handleTelemetry } from "./handler.ts";

const readList = (name: string) => new Set((Deno.env.get(name) ?? "").split(",").map((item) => item.trim()).filter(Boolean));
const origins = readList("TELEMETRY_ALLOWED_ORIGINS");
const campaigns = readList("TELEMETRY_ACTIVE_CAMPAIGNS");
const base = Deno.env.get("SUPABASE_URL");
const keyMap = Deno.env.get("SUPABASE_SECRET_KEYS");
const secret = keyMap ? (JSON.parse(keyMap) as Record<string, string>).default : undefined;
const legacy = secret ? undefined : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
Deno.serve((req) => handleTelemetry(req, {
  origins, campaigns,
  async ingest(event, source) {
    if (!base || !(secret || legacy)) throw new Error("Collector is not configured");
    const headers: Record<string, string> = { "Content-Type": "application/json", apikey: (secret ?? legacy)! };
    if (legacy) headers.Authorization = `Bearer ${legacy}`;
    const response = await fetch(new URL("/rest/v1/rpc/ingest_booth_event", base), {
      method: "POST", headers, body: JSON.stringify({ p: event, p_source: source }), signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Collector storage unavailable");
    const result = await response.json();
    if (result !== "accepted" && result !== "duplicate" && result !== "limited") throw new Error("Invalid storage response");
    return result;
  },
}));
