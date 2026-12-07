<div align="center">

<img src="public/brands/posestrip/icon-v5.png" alt="PoseStrip logo" width="104" />

# PoseStrip

**Snap. Strip. Print.**

Make photobooth strips and Instagram Stories right in your browser. Photos stay on your device; optional event analytics are opt-in.

<p>
  <img src="https://img.shields.io/badge/PHOTOS-ON--DEVICE-2b55c4?style=for-the-badge&labelColor=18181b" alt="Photos stay on-device; event analytics are opt-in" />
  <img src="https://img.shields.io/badge/FRAMES-9%20DESIGNS%20%C2%B7%204%20LAYOUTS-2b55c4?style=for-the-badge&labelColor=18181b" alt="Frames: 9 Designs, 4 Layouts" />
  <img src="https://img.shields.io/badge/EXPORT-PNG%20%C2%B7%20JPEG%20%C2%B7%20IG%20STORY-2b55c4?style=for-the-badge&labelColor=18181b" alt="Export: PNG, JPEG, IG Story" />
</p>
<p>
  <img src="https://img.shields.io/badge/STACK-NEXT.JS%2016%20%C2%B7%20REACT%2019-2b55c4?style=for-the-badge&labelColor=18181b" alt="Stack: Next.js 16, React 19" />
  <img src="https://img.shields.io/badge/THEME-LIGHT%20%26%20DARK-2b55c4?style=for-the-badge&labelColor=18181b" alt="Theme: Light & Dark" />
</p>

[Features](#features) · [Quick start](#quick-start) · [Testing](#testing) · [Configuration](#configuration) · [Contributing](#contributing)

</div>

---

## Features

- **Camera & gallery capture:** Shoot with a customizable countdown timer (`3s` / `5s` / `10s`) or upload JPG and PNG files from your device.
- **9 original frames across 4 layouts:** Choose from `4-cut`, `3-cut`, `2×2`, and `Polaroid` strips—including sticker-decorated frames.
- **Floating photo editor:** Tap any slot right on the strip preview to drag, crop, zoom, mirror, and apply `Original`, `Mono`, `Sepia`, `Warm Film`, or `Cool Fade` filters.
- **Full-screen zoom & IG Story export:** Inspect your strip full-screen, download high-resolution PNG or JPEG files, or style a 9:16 Instagram Story card.
- **Light & Dark mode:** Seamless editorial theme with frosted-glass sticky navigation.
- **Event & QR booths:** Dedicated [Business](src/app/business/page.tsx) overview and a local [Demo QR](src/app/demo-qr/page.tsx) experience for branded pop-ups and events.

## Quick start

Install Node.js 24 LTS. This repo pins pnpm 10.34.9 in [`package.json`](package.json). If pnpm is unavailable, use `npx --yes pnpm@10.34.9` in place of `pnpm`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). The default setup needs no credentials or environment file. Camera access requires `localhost` or `HTTPS`.

## Testing

### Try the booth manually

1. Select **Start photo booth**, choose a frame, and open the camera. Allow camera access and fill each slot.
2. Tap a photo on the strip preview to edit, select **Create photo strip**, then download or style an **IG Story**.
3. Block camera access in browser settings and repeat the flow with **Upload photos** (try both JPG and PNG).
4. Open the [local QR demo](http://localhost:3000/demo-qr/) and select **Open demo booth**. To scan the QR from another device, use an HTTPS preview that the device can reach.

### Run the checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:export
pnpm exec playwright install chromium
pnpm test:e2e
```

Playwright serves the static build and uses a simulated camera. Use the manual checklist to verify your device's camera.

After the build and export audit pass, run `pnpm preview` and open [127.0.0.1:4173](http://127.0.0.1:4173) to try the static export. The preview server serves files from `out/`.

## Configuration

For an approved hosted event pilot, copy [`.env.example`](.env.example) to a local `.env.local` file. Keep any existing local settings when copying.

| Variable | Default | Usage |
| --- | --- | --- |
| `NEXT_PUBLIC_EVENT_BOOTH_ENABLED` | `false` | Set to `true` to enable hosted event routes. The demo works on localhost with the default. |
| `NEXT_PUBLIC_SITE_ORIGIN` | Empty | Set the canonical HTTPS origin for stable event QR codes. An empty value uses the current origin. |
| `NEXT_PUBLIC_TELEMETRY_URL` | Empty | Set the approved HTTPS collector URL ending in `/functions/v1/telemetry` to offer opt-in event statistics. An empty value keeps statistics disabled. |

Event campaigns are currently defined in [`src/core/campaigns.ts`](src/core/campaigns.ts). Enabling the event flag exposes configured campaigns; it does not create a new campaign. CTA domains must also be added to the HTTPS allowlist in that file.

Git ignores `.env.local`. Values prefixed with `NEXT_PUBLIC_` are visible in the browser. Store credentials in your provider's server-side configuration or secret store. Supabase supplies the Edge Function's server credentials. Restart the dev server or rebuild after changing public configuration.

## Contributing

For a bug report, include the browser and OS versions, steps to reproduce, and the expected result. Use synthetic images for examples. Before opening a pull request, run the checks above and note any steps you had to verify manually.

## Assets & credits

Built by [Lucians K.](https://github.com/luciaans), [Adibayu L.](https://github.com/Adibayuluthfiansyah) & [Awe](https://github.com/aw4e).

Brand artwork is available in [`public/brands/posestrip/`](public/brands/posestrip/). The landing page uses generated sample photos. A repository license is pending.
