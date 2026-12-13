// Cloudflare Worker that introduces browsers to each other for PoseStrip shared sessions.
// Deploy: see workers/signal/README.md.
import { DurableObject } from "cloudflare:workers";
import { CODE, HOST_LIMIT, ROOM_LIFETIME_MS, addressKey, overRate, refuse, route, silent } from "./hub.mjs";

const worker = {
  async fetch(request, env) {
    const match = /^\/room\/([^/]+)$/.exec(new URL(request.url).pathname);
    if (!match || !CODE.test(match[1])) return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    // Browsers always send Origin. This keeps other websites from using the service.
    const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
    if (!allowed.includes(request.headers.get("Origin") ?? "")) return new Response("Forbidden", { status: 403 });
    // Scripts can fake Origin, so limit how fast one address can open rooms.
    const address = addressKey(request.headers.get("CF-Connecting-IP") ?? "local");
    const { success } = await env.LIMITER.limit({ key: address });
    // The binding above is approximate. Hosting writes to storage, so it also gets an exact count.
    const hosting = new URL(request.url).searchParams.get("role") === "host";
    if (!success || (hosting && !await env.ROOM.get(env.ROOM.idFromName(`ip:${address}`)).allowHost())) return new Response("Too many requests", { status: 429 });
    return env.ROOM.get(env.ROOM.idFromName(match[1])).fetch(request);
  },
};
export default worker;

export class Room extends DurableObject {
  #peers() {
    return this.ctx.getWebSockets().map((ws) => ({ ws, ...ws.deserializeAttachment() }));
  }

  // Runs on the object named after a network address, never on a room. CODE cannot match "ip:".
  async allowHost() {
    const rate = overRate((await this.ctx.storage.get("hosts")) ?? { t: 0, n: 0 }, Date.now(), HOST_LIMIT);
    if (rate.over) return false;
    await this.ctx.storage.put("hosts", { t: rate.t, n: rate.n });
    if (rate.n === 1) await this.ctx.storage.setAlarm(rate.t + HOST_LIMIT.windowMs);
    return true;
  }

  async fetch(request) {
    const role = new URL(request.url).searchParams.get("role");
    const [client, server] = Object.values(new WebSocketPair());
    // shortcut: one stored flag per room code stays forever, delete old rooms if storage ever matters.
    const used = role === "host" && await this.ctx.storage.get("used");
    const now = Date.now();
    const peers = this.#peers();
    const idle = silent(peers, now);
    for (const { ws } of idle) ws.close(4408, "No hello");
    const refused = refuse(peers.filter((peer) => !idle.includes(peer)), role, used);
    if (refused) {
      server.accept();
      server.close(refused.code, refused.reason);
      return new Response(null, { status: 101, webSocket: client });
    }
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, role, t: now, n: 0, joined: now });
    server.send(JSON.stringify({ t: "welcome", id, role }));
    if (role === "host") {
      await this.ctx.storage.put("used", true);
      await this.ctx.storage.setAlarm(now + ROOM_LIFETIME_MS);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, text) {
    const sender = ws.deserializeAttachment();
    const rate = overRate(sender, Date.now());
    if (rate.over) return ws.close(1008, "Too many messages");
    ws.serializeAttachment({ ...sender, t: rate.t, n: rate.n });
    const peers = this.#peers();
    const result = route(sender, text, peers);
    if (!result) return;
    if (sender.role === "guest" && JSON.parse(result.text).t === "hello") ws.serializeAttachment({ ...ws.deserializeAttachment(), hello: true });
    const target = peers.find((peer) => peer.id === result.to)?.ws;
    target?.send(result.text);
    if (result.closeTarget) target?.close(4403, "Declined");
  }

  webSocketClose(ws) {
    const gone = ws.deserializeAttachment();
    if (!gone) return;
    const peers = this.#peers().filter((peer) => peer.id !== gone.id);
    if (gone.role === "host") {
      for (const peer of peers) peer.ws.close(4410, "The host left");
    } else {
      peers.find((peer) => peer.role === "host")?.ws.send(JSON.stringify({ t: "left", from: gone.id }));
    }
  }

  webSocketError(ws) {
    ws.close(1011, "Error");
  }

  async alarm() {
    for (const { ws } of this.#peers()) ws.close(4410, "Session expired");
    await this.ctx.storage.delete("hosts");
  }
}
