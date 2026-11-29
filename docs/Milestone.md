# PoseStrip — MVP Milestones

**Status:** planning baseline; all milestones pending verification.  

## 1. Execution rules

- Implement milestones in dependency order; no milestone is complete without evidence.
- Keep photo processing local and maintain a working public booth throughout development.
- No out-of-scope feature, backend expansion or infrastructure migration without a separate design review.
- Record test results, commit references, preview deployment and unresolved defects. Never commit personal photos, secrets or raw production telemetry.
- A failed release gate blocks the affected release; fix and rerun relevant tests.

## 2. Roadmap

| ID | Deliverable | Requirements | Depends on | Status |
|---|---|---|---|---|
| M0 | Foundation | NFR-07 | — | Pending |
| M1 | Camera and upload | FR-02–04, FR-09 | M0 | Pending |
| M2 | Frame and photo engine | FR-04–07 | M1 | Pending |
| M3 | Public booth | FR-01, FR-08–10 | M2 | Pending |
| M4 | Themed booth and telemetry | FR-11–15 | M3 | Pending |
| M5 | Quality and release readiness | NFR-01–08, FR-16 if required | M3 for A; M4 for B | Pending |
| M6 | Release and field validation | Applicable FR/NFR | M5 for corresponding release | Pending |
| M7 | MVP closeout | Regression and evidence review | M6 | Pending |

## M0 — Foundation

- [ ] Initialize Next.js App Router, TypeScript strict, pnpm, Tailwind and test tooling.
- [ ] Set up CI, static export, preview hosting and public routes.
- [ ] Define versioned frame/campaign schemas and fixtures.
- [ ] Confirm package compatibility and name availability before public launch.

Exit: clean install, lint, typecheck, test, static build and preview smoke pass.

## M1 — Camera and upload

- [ ] Camera permission, preview, camera switching, countdown and capture.
- [ ] Basic gallery upload fallback, cancellation and recoverable error handling.
- [ ] Stop streams on switch, cancel and navigation; handle late permission results.
- [ ] Test actual iOS Safari and Android Chrome; no microphone request.

Exit: capture and fallback work on supported devices; stream cleanup verified.

## M2 — Frame and photo engine

- [ ] Implement 1–4 slots, crop, pan/zoom, retake, filters and composition.
- [ ] Validate frame bounds, file type and decoded dimensions; normalize orientation once.
- [ ] Implement PNG/JPEG export, resource cleanup and lower-resolution retry.
- [ ] Prepare four layout types and at least eight licensed/original frame designs.
- [ ] Test golden images, invalid files, mirror behavior and memory budgets.

Exit: fixtures pass, exports match layouts and device tests show no blocking failures.

## M3 — Public booth (MVP A)

- [ ] Landing, frame catalog, responsive booth, review and share/download fallback.
- [ ] Privacy notice, terms, accessibility, metadata and static SEO pages.
- [ ] Complete all P0 acceptance tests and stage production build.

Exit: public user journey works without login; eligible for M5 public release gate.

## M4 — Themed booth (MVP B)

- [ ] Static campaign config, stable slug, versioned assets and QR.
- [ ] Optional validated HTTPS CTA and inactive/unknown slug behavior.
- [ ] Restricted telemetry collector, schema validation, dedup, rate limiting and retention.
- [ ] Aggregate reporting fixture; consent/opt-out and telemetry outage tests.

Exit: P1 requirements pass with synthetic demo data; no photo upload or public access to telemetry records.

## M5 — Quality and release gates

- [ ] Test supported device/browser matrix and Instagram/TikTok fallback.
- [ ] Run 20 consecutive sessions per selected test device; verify camera cleanup.
- [ ] Inspect network traffic for unintended image transmission; verify security headers.
- [ ] Measure landing performance, check accessibility and test rollback.
- [ ] For B: verify QR, CTA, telemetry, report, asset permissions and low-light/network conditions as applicable.
- [ ] If offline is required: verify cached assets, interrupted connection and stale-config handling.

Exit A: all applicable P0/NFR gates pass. Exit B: all applicable P0/P1/NFR gates pass including telemetry. No unresolved critical privacy or security finding.

## M6 — Release and field validation

- [ ] Deploy approved scope and smoke-test live routes.
- [ ] Collect permitted aggregate quality metrics and user feedback.
- [ ] Record completion/export reliability, sample sizes and missingness; do not present intent events as confirmed external actions.
- [ ] Fix release blockers, rerun affected tests and document limitations.

Exit: release evidence and field test report available. A may release independently of B; B must still complete M4 and its M5 gate before release.

## M7 — MVP closeout

- [ ] Review PRD coverage and architecture deviations.
- [ ] Verify regressions, outstanding defects, deployment and rollback documentation.
- [ ] Record final quality results and deferred items.

Exit: maintainer accepts MVP completion or records blockers. Future work requires a separate scope decision.

## 3. Evidence template

For each milestone record: status (Pending / In progress / Blocked / Passed), commit, test command/result, device/browser matrix where applicable, preview URL if public, deviations, unresolved issues and reviewer. Use synthetic fixtures and redact sensitive operational details.
