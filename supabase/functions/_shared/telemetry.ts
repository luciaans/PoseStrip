import { z } from "zod";

export const boothEvents = [
  "booth_opened", "session_started", "camera_permission_granted", "camera_permission_denied",
  "upload_fallback_used", "capture_completed", "composition_completed", "export_attempted",
  "export_completed", "download_requested", "share_requested", "cta_clicked", "session_error",
] as const;

export type BoothEvent = typeof boothEvents[number];
export const telemetrySchema = z.object({
  event_id: z.uuidv4(),
  session_id: z.uuidv4(),
  campaign_id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64),
  event_name: z.enum(boothEvents),
  attempt_id: z.uuidv4().optional(),
  device_class: z.enum(["mobile", "desktop"]),
  error_code: z.enum(["camera", "upload", "export"]).optional(),
  client_timestamp: z.iso.datetime(),
}).strict().superRefine((event, ctx) => {
  if (["export_attempted", "export_completed"].includes(event.event_name) && !event.attempt_id) {
    ctx.addIssue({ code: "custom", path: ["attempt_id"], message: "Required for export events" });
  }
});
