# PoseStrip

<img src="public/brands/posestrip/logo-v1.png" alt="PoseStrip wordmark beside two overlapping photo strips" width="326" />

A free browser photo booth for turning camera shots or gallery photos into printable photo strips. Photos are processed on your device.

[Quick start](#quick-start) · [Testing](#testing) · [Configuration](#configuration) · [Contributing](#contributing)

## Features

- Capture photos with a countdown or upload JPG and PNG files from your gallery.
- Choose from eight original frames across four layouts.
- Crop, zoom, mirror, and apply filters to individual photos.
- Download a PNG or JPEG, or use your device’s share sheet where supported.
- Try a themed booth and its QR code with the included demo event.

## Quick start

Install Node.js 24 LTS. This repo pins pnpm 10.34.9 in [`package.json`](package.json). If pnpm is unavailable, use `npx --yes pnpm@10.34.9` in place of `pnpm`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). The default setup needs no credentials or environment file. Camera access requires localhost or HTTPS.

## Testing

### Try the booth manually

1. Select **Start photo booth**, choose a frame, and open the camera. Allow camera access and fill each slot.
2. Edit a photo, select **Create photo strip**, then download and open the result.
3. Block camera access in browser settings and repeat the flow with **Upload photos**. Try a JPG and a PNG.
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

Playwright serves the static build and uses a simulated camera. Use the manual checklist to verify your laptop’s camera.

After the build and export audit pass, run `pnpm preview` and open [127.0.0.1:4173](http://127.0.0.1:4173) to try the static export. The preview server serves files from `out/`.

## Configuration

For an approved hosted event pilot, copy [`.env.example`](.env.example) to a local `.env.local` file. Keep any existing local settings when copying.

| Variable | Default | Usage |
| --- | --- | --- |
| `NEXT_PUBLIC_EVENT_BOOTH_ENABLED` | `false` | Set to `true` to enable hosted event routes. The demo works on localhost with the default. |
| `NEXT_PUBLIC_SITE_ORIGIN` | Empty | Set the canonical HTTPS origin for stable event QR codes. An empty value uses the current origin. |
| `NEXT_PUBLIC_TELEMETRY_URL` | Empty | Set the approved HTTPS collector URL ending in `/functions/v1/telemetry` to offer opt-in event statistics. An empty value keeps statistics disabled. |

Git ignores `.env.local`. Values prefixed with `NEXT_PUBLIC_` are visible in the browser. Store credentials in your provider’s server-side configuration or secret store. Supabase supplies the Edge Function’s server credentials. Restart the dev server or rebuild after changing public configuration.

## Contributing

For a bug report, include the browser and OS versions, steps to reproduce, and the expected result. Use synthetic images for examples. Before opening a pull request, run the checks above and note any steps you had to verify manually.

## Assets and license

Brand artwork is available as a [full logo](public/brands/posestrip/logo-v1.png) and an [app icon](public/brands/posestrip/icon-v1.png).

The landing page uses generated sample photos. The eight original frames are drawn in the browser. A repository license is pending.
