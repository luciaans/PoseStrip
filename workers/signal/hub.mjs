// Rules for one shared-session room. No Cloudflare APIs here, so the rules can be unit tested.
// A room has one host and a few guests. The server only relays small connection messages.
// Photos and video never pass through it: they travel over WebRTC between the browsers.

export const CODE = /^[A-HJ-NP-Z2-9]{8}$/;
export const MAX_GUESTS = 5;
// An offer with video codecs is several times larger than a data-channel-only offer.
export const MAX_MESSAGE = 32 * 1024;
const MAX_SDP = 24_000;
export const RATE_LIMIT = { messages: 200, windowMs: 10_000 };
export const ROOM_LIFETIME_MS = 2 * 60 * 60 * 1000;
export const HELLO_MS = 10_000;
// New sessions per network address. Each one costs storage writes.
export const HOST_LIMIT = { messages: 10, windowMs: 60_000 };

// Who may send what. The host answers guests one by one, guests only talk to the host.
const fromGuest = new Set(["hello", "answer", "ice"]);
const fromHost = new Set(["offer", "ice", "deny"]);

// Guests that never said hello. They are invisible to the host but would hold every guest slot.
export const silent = (peers, now) => peers.filter((peer) => peer.role === "guest" && !peer.hello && now - peer.joined > HELLO_MS);

// peers: [{ id, role }] currently connected. Returns null when the newcomer may join.
// used: the room had a host before, so an old invite link cannot be taken over.
export function refuse(peers, role, used = false) {
  const host = peers.some((peer) => peer.role === "host");
  if (role === "host") return host || used ? { code: 4409, reason: "Room code in use" } : null;
  if (role !== "guest") return { code: 4400, reason: "Unknown role" };
  if (!host) return { code: 4404, reason: "Session not found" };
  return peers.filter((peer) => peer.role === "guest").length >= MAX_GUESTS ? { code: 4429, reason: "Session is full" } : null;
}

export function overRate(state, now, limit = RATE_LIMIT) {
  if (now - state.t > limit.windowMs) return { t: now, n: 1, over: false };
  return { t: state.t, n: state.n + 1, over: state.n + 1 > limit.messages };
}

// One IPv6 user holds a whole /64, so count the prefix, not the full address.
export function addressKey(ip) {
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  return [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end].slice(0, 4).join(":");
}

// Copies only known fields, so nothing else a client sends is ever relayed.
function clean(message) {
  const out = { t: message.t };
  if (typeof message.sdp === "string" && message.sdp.length <= MAX_SDP) out.sdp = message.sdp;
  if (message.candidate && typeof message.candidate === "object") {
    const { candidate, sdpMid, sdpMLineIndex } = message.candidate;
    if (typeof candidate === "string" && candidate.length <= 600) out.candidate = { candidate, sdpMid: typeof sdpMid === "string" && sdpMid.length <= 64 ? sdpMid : null, sdpMLineIndex: Number.isInteger(sdpMLineIndex) ? sdpMLineIndex : null };
  }
  if (typeof message.name === "string") out.name = message.name.replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 24);
  return out;
}

// Decides where one incoming text goes. Returns { to, text, closeTarget } or null to drop it.
export function route(sender, text, peers) {
  if (typeof text !== "string" || text.length > MAX_MESSAGE) return null;
  let message;
  try { message = JSON.parse(text); } catch { return null; }
  if (!message || typeof message !== "object" || typeof message.t !== "string") return null;
  const allowed = sender.role === "host" ? fromHost : fromGuest;
  if (!allowed.has(message.t)) return null;
  const body = clean(message);
  if (sender.role === "guest") {
    const host = peers.find((peer) => peer.role === "host");
    return host ? { to: host.id, text: JSON.stringify({ ...body, from: sender.id }) } : null;
  }
  const target = peers.find((peer) => peer.role === "guest" && peer.id === message.to);
  return target ? { to: target.id, text: JSON.stringify(body), closeTarget: message.t === "deny" } : null;
}
