# PoseStrip — System Architecture

**Versi:** 1.0 | 29 November 2026 | **Status:** baseline desain, belum diuji.  

## 1. Architectural drivers

Mobile-first, privacy-first, browser-based photobooth. Public and themed booths share one engine. Photos stay in the browser throughout MVP processing. TypeScript frontend; no general-purpose backend is required for MVP A. MVP B uses a narrowly scoped telemetry collector.

## 2. Technology stack dan tahapan

| Layer | MVP |
|---|---|
| Frontend | TypeScript strict, Next.js App Router static export, React |
| UI | Tailwind CSS, custom UI, shadcn/ui seperlunya |
| State | useReducer + discriminated union |
| Image | MediaDevices, Canvas 2D, createImageBitmap dengan fallback, Blob |
| Validation | Zod, JSON schema contract |
| Local storage | in-memory photo buffers; idb/IndexedDB hanya untuk preferensi/asset lokal bila diperlukan |
| Campaign | JSON statis dan aset versioned |
| Analytics | Supabase Edge Function ringan + PostgreSQL khusus telemetry pada MVP B |
| Auth | Tidak ada login MVP |
| Database | Tidak ada di A; Supabase PostgreSQL untuk telemetry B |
| API | Tidak ada API bisnis pada MVP |
| Storage | Aset statis same-origin |
| Deployment | Cloudflare Pages HTTPS/CDN |
| Tests | Vitest, Playwright, real devices |
| CI/CD | pnpm lockfile, GitHub Actions, preview dan production |
| Observability | Telemetry terkontrol, error code tanpa foto |

Tidak ada Hono, Rust/WASM, Kubernetes, Redis atau microservices dalam MVP. Supabase Edge Function hanyalah collector telemetry sempit, bukan backend aplikasi umum. Versi dependency dipilih dan dipin saat M0 setelah compatibility check; kuota dan syarat provider diperiksa sebelum deploy. Tidak mengasumsikan free tier tanpa batas.

## 3. MVP architecture

```mermaid
flowchart TD
  U[Public visitor] --> W[Cloudflare Pages: static Next.js]
  P[Themed QR or link] --> W
  W --> C[Static frame and campaign JSON]
  W --> E[Shared browser photo engine]
  E --> M[Camera or file input]
  M --> R[Crop, compose and export locally]
  R --> D[Download or native share]
  W -. allowlisted telemetry only .-> T[Supabase Edge Function]
  T --> S[(Restricted telemetry tables)]
  S --> A[Authorized aggregate report]
```

MVP A dapat diluncurkan tanpa database/server. MVP B menambahkan collector minimal agar uji lapangan terukur; collector wajib lulus sebelum rilis MVP B; observasi manual hanya untuk pengujian awal. Semua komposisi dilakukan browser, bukan server. Aset frame tersedia melalui CDN, foto hasil capture berada di memori sementara. Share langsung OS adalah tindakan pengguna, bukan cloud upload PoseStrip.

### Routes and static export

- `/` landing; `/frames/` katalog statis; `/privacy/`, `/terms/`.
- `/booth/` public flow, `/booth/?slug=demo-event` branded flow. Query dibaca di client component dengan Suspense bila diperlukan untuk static export.
- Themed booth slug stabil menunjuk manifest campaign aktif. Config/asset static deployment untuk themed booth; tidak membutuhkan admin panel.
- Unknown slug/expired config: tampilkan pesan dan link public booth; jangan diam-diam gunakan campaign salah.
- Dynamic path runtime `/e/[slug]` tidak diasumsikan tersedia di static export. URL cantik kelak dengan build-time path atau routing/runtime yang diuji.
- `output: 'export'`; hasil `out/` di-deploy. Hindari server actions, runtime route handler, default image optimization server dan fitur runtime lain yang tidak kompatibel. Uji production build, direct navigation dan refresh di Pages.

### Repository MVP

```text
posestrip/
  src/app/                  # landing, booth, frames, privacy, terms
  src/components/           # UI & shared
  src/features/             # camera, capture, editor, export, campaign
  src/core/photo-engine/    # pure compose/transform functions
  src/core/frame-engine/    # schema + renderer
  src/core/session-engine/  # reducer, transitions
  src/lib/analytics/        # typed event adapter
  src/lib/config/           # campaign repository interface
  src/lib/storage/          # optional local preferences
  public/frames/
  public/campaigns/
  public/brands/
  supabase/functions/telemetry/
  supabase/migrations/
  tests/{unit,integration,e2e,fixtures}/
  docs/
  .github/workflows/
```

Do not create empty backend/ or separate packages until required. Business logic independent of React where practical; adapters isolate campaign data and analytics transport.

## 4. Photo engine design

Modules: CameraManager (stream ownership, constraints), SessionReducer (pure transitions), ImageDecoder (validation/orientation/resize), FrameRenderer (crop and compose), ExportService (Blob/share/download), ResourceRegistry (stream, bitmap, object URL, timers cleanup).

| State | Event → next |
|---|---|
| idle | start_camera → permission; upload → upload |
| permission | granted → preview; denied/error → error; cancel → idle |
| preview | start → countdown; switch → permission after cleanup; upload → upload |
| countdown | timer → capture; cancel → preview |
| capture | success → preview if slots remain, otherwise review; error → error |
| upload | valid → review or upload for remaining slots; invalid → recoverable error |
| review | retake → preview/permission or upload; compose → compose |
| compose | success → export; fail → review/error |
| export | blob ready → done; fail → review/error |
| done | share/download stays done; new session → idle |
| error | retry appropriate state, upload fallback or cancel |

Global cancel/navigation: invalidate operation token, stop all tracks, cancel timers, close ImageBitmap and revoke URLs; late camera promise must stop returned stream if session no longer active. Capture only after video metadata and usable dimensions. Prevent concurrent countdown/capture. On visibility loss, pause/cancel countdown and stop camera as appropriate; user explicitly resumes. No microphone. Front preview mirrored; export mirror user choice. Review must preserve other slots on retake. No persistent raw photos by default.

### Frame contract v1

```json
{
  "schemaVersion": 1,
  "id": "retro-4cut",
  "canvas": {"width": 1200, "height": 3600},
  "overlay": "/frames/retro-4cut-v1.png",
  "slots": [
    {"id":"1","x":0.08,"y":0.035,"w":0.84,"h":0.21},
    {"id":"2","x":0.08,"y":0.27,"w":0.84,"h":0.21},
    {"id":"3","x":0.08,"y":0.505,"w":0.84,"h":0.21},
    {"id":"4","x":0.08,"y":0.74,"w":0.84,"h":0.21}
  ]
}
```

Validate unique slot IDs, 1–4 slots, finite normalized coordinates, x+w and y+h <=1, positive sizes, supported schema version and dimension bounds. Frame asset must align with slots. Layer order: background → clipped photos → PNG overlay → optional text/sticker. Use same-origin assets or verified CORS. Render at target pixel dimensions independent of device pixel ratio. Avoid arbitrary HTML/SVG. Future user frame: PNG signature, dimension limits, manual slot correction, local-only persistence; auto-detect is optional P2.

### Initial resource budgets (test-driven)

- Input file <=15 MB, decoded pixel cap proposed 24 MP; inspect header where supported before decoding, reject malformed/oversized input, resize longest edge <=2000 px. File size alone does not bound decoded memory. Unsupported HEIC/other formats get actionable message.
- Frame asset <=5 MB and <=4.32 MP; max output 1200x3600 for 4-cut (4.32 MP); other aspect ratios within pixel budget. Fallback 800x2400. RGBA at 1200x3600 ~17.28 MB decimal per buffer, not total process memory.
- Normalize orientation once using tested decode path; avoid double EXIF rotation. Limit concurrent decodes, release originals as soon as normalized, compose sequentially, use toBlob not base64. Handle null Blob and allocation failure with lower-resolution retry.
- Native share requires supported `navigator.canShare({files})` and user activation; generate Blob before share click. Fallback download or clear OS save instructions.

## 5. Campaign contract

```json
{
  "schemaVersion": 1,
  "partnerSlug": "demo-event",
  "campaignId": "demo-001",
  "revision": 1,
  "status": "active",
  "brand": {"name":"Demo Event","logo":"/brands/demo/logo.png","primaryColor":"#C5A572"},
  "frameIds": ["retro-4cut"],
  "cta": {"label":"Discover next event","url":"https://example.com/events"},
  "privacy": {"cloudUpload":false}
}
```

Config is public, not secret. Validate slug, status, asset references, colors and HTTPS CTA allowlist; never evaluate config as code. Asset owner permission required before logo publication. QR remains stable as campaign changes; retain previous deploy for rollback. Cache versioned assets, revalidate campaign manifest, and make stale offline campaign behavior explicit. No authentication fields required.

## 6. Telemetry and privacy

Proposed minimal endpoint: `POST /functions/v1/telemetry`. Public ingestion, no trusted client secret. Payload schema: event_id UUID, session_id random UUID (per session), event_name enum, campaign_id optional, attempt_id optional, device_class coarse enum, error_code optional enum, client timestamp (untrusted). Server timestamp authoritative for ingest. Allowlist active campaign IDs, cap payload (e.g. 4 KB/event), reject unknown keys, invalid types and image/base64 payloads; dedup event_id; rate limit and budget cap. CORS is browser policy, not authentication. Public metrics are susceptible to abuse; exclude obvious invalid events and disclose uncertainty.

Event enum: booth_opened, session_started, camera_permission_granted, camera_permission_denied, upload_fallback_used, capture_completed, composition_completed, export_attempted, export_completed, download_requested, share_requested, cta_clicked, session_error. Error codes categorical only. Do not send image, Blob, filename, EXIF, free-text error, fingerprint, email or exact location. No replay/recording of camera/editor DOM. Do not log payloads or IP persistently where configurable; review provider access-log retention separately.

Tables MVP B: `telemetry_events(event_id PK, session_id, campaign_id, event_name, attempt_id, device_class, error_code, received_at)`; index campaign_id/received_at; restricted writes through function with server-side credentials; public DB access denied by RLS and grants. Authorized maintainer accesses aggregate report through authorized tooling. Proposed raw retention 30 days, aggregate 12 months, scheduled deletion and documented policy; validate operational/legal needs. Respect consent/opt-out policy before emission. No unbounded queue; failed telemetry dropped or short-lived retry only, never blocks photography. Report sample counts and missingness. Data definitions in prd.md.

## 7. Security and testing

Threats: XSS via config, malformed PNG or huge decompression, camera lifecycle leak, malicious CTA, analytics spam, dependency compromise . Controls: schema validation, resource caps, same-origin assets, restrictive CSP compatible with Next static output (test hashes/nonces strategy), Permissions-Policy camera=(self), microphone=(), HTTPS, Referrer-Policy, no secrets in NEXT_PUBLIC, dependency/lockfile scan. CSP must be tested rather than blindly enforced; no camera embed on MVP. For legal/UU PDP review, identify processor/controller and consent needs before cloud photo collection. Client-only does not eliminate all personal data risk.

Testing: unit reducer transitions and invalid events, frame bounds, crop math, config validation; golden-image tolerance tests; integration file decoding and cleanup; Playwright fake camera and failure cases, actual iOS Safari/Android Chrome for permission and share (emulation is not substitute). Network inspection assert no photo upload. Test 20 consecutive sessions on named devices, capture/export memory and failure recovery. Test QR, CTA, expired config, analytics dedup/rate limit, provider outage and offline if required. Test accessibility keyboard, labels, countdown announcements and touch. Release only after applicable prd.md gates.

## 8. Build and deployment

Use pnpm with a frozen lockfile. CI runs lint, typecheck, unit tests, static build and E2E tests. Deploy `out/` to a preview environment, verify direct routes and refresh, then release after milestone gates. Roll back to last known good static deployment. Document required environment variable names only in an example file; never commit actual credentials, provider project identifiers or real event data. Telemetry deployment uses separate restricted credentials and is verified independently. No runtime image processing service.

## 9. Future architecture boundary

A Go + Gin REST API and PostgreSQL may be introduced in a separate design revision when dynamic configuration is needed. Keep the photo engine independent from the transport layer; replace static config through an adapter rather than rewriting the engine. No future backend implementation is required in the MVP. No Hono.

## 10. Status

Design baseline only. Compatibility, resource budgets, provider configuration and actual device performance require verification. See milestone.md for implementation gates.
