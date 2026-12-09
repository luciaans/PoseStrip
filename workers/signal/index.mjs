// Cloudflare Worker that introduces browsers to each other for PoseStrip shared sessions.
// Deploy: see workers/signal/README.md.
import { DurableObject } from "cloudflare:workers";
import { CODE, ROOM_LIFETIME_MS, overRate, refuse, route } from "./hub.mjs";

const worker = {
  async fetch(request, env) {
    const match = /^\/room\/([^/]+)$/.exec(new URL(request.url).pathname);
    if (!match || !CODE.test(match[1])) return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    // Browsers always send Origin. This keeps other websites from using the service.
    const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
    if (!allowed.includes(request.headers.get("Origin") ?? "")) return new Response("Forbidden", { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(match[1])).fetch(request);
  },
};
export default worker;

export class Room extends DurableObject {
  #peers() {
    return this.ctx.getWebSockets().map((ws) => ({ ws, ...ws.deserializeAttachment() }));
  }

  async fetch(request) {
    const role = new URL(request.url).searchParams.get("role");
    const [client, server] = Object.values(new WebSocketPair());
    const refused = refuse(this.#peers(), role);
    if (refused) {
      server.accept();
      server.close(refused.code, refused.reason);
      return new Response(null, { status: 101, webSocket: client });
    }
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, role, t: Date.now(), n: 0 });
    server.send(JSON.stringify({ t: "welcome", id, role }));
    if (role === "host") await this.ctx.storage.setAlarm(Date.now() + ROOM_LIFETIME_MS);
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
  }
}
