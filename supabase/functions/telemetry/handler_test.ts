import { handleTelemetry } from "./handler.ts";

const origin = "https://preview.example";
const defaultOptions = {
  origins: new Set([origin]),
  campaigns: new Set(["demo-001"]),
  ingest: (_event: unknown, _source: string) => Promise.resolve("accepted" as const),
};
const event = {
  event_id: "180cfad4-82df-454d-9bdb-c41880a76ac4",
  session_id: "180cfad4-82df-454d-9bdb-c41880a76ac5",
  campaign_id: "demo-001",
  event_name: "session_started",
  device_class: "mobile",
  client_timestamp: "2026-11-30T00:00:00.000Z",
};

function request(payload: unknown = event, options: { origin?: string; method?: string; raw?: string } = {}) {
  const method = options.method ?? "POST";
  return new Request("https://collector.example/functions/v1/telemetry", {
    method, headers: { origin: options.origin ?? origin, "content-type": "application/json" },
    body: method === "POST" ? options.raw ?? JSON.stringify(payload) : undefined,
  });
}

function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
}

Deno.test("supports strict CORS and accepts valid requests", async () => {
  const preflight = await handleTelemetry(request(event, { method: "OPTIONS" }), defaultOptions);
  equal(preflight.status, 204);
  equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  equal((await handleTelemetry(request(), defaultOptions)).status, 204);
  equal((await handleTelemetry(request(event, { origin: "https://unknown.example" }), defaultOptions)).status, 403);
  equal((await handleTelemetry(request(event, { method: "GET" }), defaultOptions)).status, 405);
});

Deno.test("rejects unexpected fields, invalid or unlisted events and oversized bodies before ingest", async () => {
  let ingested = 0;
  const options = { ...defaultOptions, ingest: () => { ingested++; return Promise.resolve("accepted" as const); } };
  equal((await handleTelemetry(request({ ...event, image: "synthetic" }), options)).status, 400);
  equal((await handleTelemetry(request({ ...event, campaign_id: "closed-campaign" }), options)).status, 400);
  equal((await handleTelemetry(request(event, { raw: "{" }), options)).status, 400);
  equal((await handleTelemetry(request(event, { raw: "a".repeat(4097) }), options)).status, 413);
  equal(ingested, 0);
});

Deno.test("returns safe responses for duplicates, rate limits and storage outage", async () => {
  equal((await handleTelemetry(request(), { ...defaultOptions, ingest: () => Promise.resolve("duplicate") })).status, 204);
  equal((await handleTelemetry(request(), { ...defaultOptions, ingest: () => Promise.resolve("limited") })).status, 429);
  const outage = await handleTelemetry(request(), { ...defaultOptions, ingest: () => Promise.reject(new Error("Unavailable")) });
  equal(outage.status, 503);
  equal(await outage.text(), "");
});
