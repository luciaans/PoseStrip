"use client";

import { useEffect, useRef, useState } from "react";
import type { Campaign } from "@/core/campaigns";
import type { BoothEvent } from "../../supabase/functions/_shared/telemetry";

const configuredEndpoint = process.env.NEXT_PUBLIC_TELEMETRY_URL;
function endpoint() {
  if (!configuredEndpoint) return;
  try {
    const url = new URL(configuredEndpoint);
    if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash
      && url.pathname === "/functions/v1/telemetry") return url.href;
  } catch { /* No telemetry until a valid HTTPS collector is configured. */ }
}
const telemetryUrl = endpoint();

export function useTelemetry(campaign: Campaign | undefined) {
  const session = useRef<string | null>(null);
  const [consent, setConsent] = useState(false);
  const enabled = Boolean(campaign && telemetryUrl);

  function track(event: BoothEvent, attempt?: string, error?: "camera" | "upload" | "export") {
    if (!consent || !campaign || !telemetryUrl || !session.current) return;
    void fetch(telemetryUrl, {
      method: "POST",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        event_id: crypto.randomUUID(), session_id: session.current, campaign_id: campaign.campaignId,
        event_name: event, attempt_id: attempt, error_code: error,
        device_class: matchMedia("(pointer: coarse)").matches ? "mobile" : "desktop",
        client_timestamp: new Date().toISOString(),
      }),
    }).catch(() => { /* Photography continues when the collector is unavailable. */ });
  }

  function start() {
    if (!enabled || !consent || session.current) return;
    session.current = crypto.randomUUID();
    track("booth_opened");
    track("session_started");
  }

  useEffect(() => {
    const clear = () => { session.current = null; };
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, []);

  function reset() { session.current = null; }
  function changeConsent(next: boolean) {
    if (!next) reset();
    setConsent(next);
  }

  return { enabled, consent, changeConsent, track, start, reset };
}
