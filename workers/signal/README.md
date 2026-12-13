# PoseStrip signal server

A Cloudflare Worker with one Durable Object per shared session. It only introduces browsers to each other. Photos and duo camera video never pass through it: they travel over encrypted WebRTC connections between the browsers.

## Rules it enforces

- Room codes are 8 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- Only origins listed in `ALLOWED_ORIGINS` (`wrangler.jsonc`) can open a room.
- One host per code, at most 5 guests, messages up to 32 KB, 200 messages per 10 seconds per connection.
- The server stamps who sent each message. Only the host can address guests, and guests can only address the host.
- A room closes 2 hours after the host opened it, or when the host leaves. Its code cannot be hosted again.
- A guest that sends no `hello` within 10 seconds loses its slot when the next person connects.
- One IP address (IPv6: one /64) can start 10 sessions per minute. This count is exact.
- All connections from one address are also limited to about 60 per minute (`ratelimits` in `wrangler.jsonc`). Cloudflare only approximates this limit, so do not rely on it.

## Run locally

```
pnpm exec wrangler dev -c workers/signal/wrangler.jsonc --ip 127.0.0.1 --port 8787 --local
```

Build the site with `NEXT_PUBLIC_SIGNAL_URL=http://127.0.0.1:8787`.

## Deploy

Workers Builds deploys this Worker from the `main` branch. Root directory is `workers/signal` (a folder, not a branch name), and the build command stays empty.

Without a CLI on your laptop: in the Cloudflare dashboard open Workers & Pages, Create, Import a repository, pick this repo, set the root directory to `workers/signal` and the deploy command to `npx wrangler deploy`.

With the CLI: `pnpm exec wrangler login`, then `pnpm exec wrangler deploy -c workers/signal/wrangler.jsonc`.

Before deploying, set `ALLOWED_ORIGINS` in `wrangler.jsonc` to the real site origin, for example `https://posestrip.pages.dev`. Then set `NEXT_PUBLIC_SIGNAL_URL` to the Worker address in the Pages build environment.

On Vercel, also replace the Worker address in `connect-src` in `vercel.json`.

## Limits

There is no TURN relay, so a few strict networks cannot connect. Free-tier quotas change; check them before a large event.
