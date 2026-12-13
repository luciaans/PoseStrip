import { describe, expect, it } from "vitest";
import { CODE, HELLO_MS, HOST_LIMIT, MAX_GUESTS, MAX_MESSAGE, RATE_LIMIT, addressKey, overRate, refuse, route, silent } from "../../workers/signal/hub.mjs";

const host = { id: "h", role: "host" };
const guest = (id: string) => ({ id, role: "guest" });

describe("signal hub", () => {
  it("accepts only 8 character codes without look-alike characters", () => {
    expect(CODE.test("ABCD2345")).toBe(true);
    for (const bad of ["abcd2345", "ABCD234", "ABCD23456", "ABCD234O", "ABCD234I", "ABCD2341"]) expect(CODE.test(bad)).toBe(false);
  });

  it("lets one host open a room and guests join only while the host is present", () => {
    expect(refuse([], "host")).toBeNull();
    expect(refuse([host], "host")?.code).toBe(4409);
    expect(refuse([], "guest")?.code).toBe(4404);
    expect(refuse([host], "guest")).toBeNull();
    expect(refuse([host], "admin")?.code).toBe(4400);
  });

  it("refuses a second host, even after the first one left", () => {
    expect(refuse([], "host", true)?.code).toBe(4409);
  });

  it("frees the slots of guests that never say hello", () => {
    const peers = [{ ...guest("g1"), joined: 0 }, { ...guest("g2"), joined: 0, hello: true }, { ...guest("g3"), joined: HELLO_MS }, host];
    expect(silent(peers, HELLO_MS + 1).map((peer: { id: string }) => peer.id)).toEqual(["g1"]);
  });

  it("does not relay an oversized sdpMid", () => {
    const sent = route(guest("g1"), JSON.stringify({ t: "ice", candidate: { candidate: "a", sdpMid: "x".repeat(65) } }), [host, guest("g1")]);
    expect(JSON.parse(sent!.text).candidate.sdpMid).toBeNull();
  });

  it("limits new sessions per address and counts an IPv6 /64 as one", () => {
    expect(overRate({ t: 0, n: HOST_LIMIT.messages - 1 }, 1, HOST_LIMIT).over).toBe(false);
    expect(overRate({ t: 0, n: HOST_LIMIT.messages }, 1, HOST_LIMIT).over).toBe(true);
    expect(addressKey("2001:db8:1:2:aaaa::1")).toBe(addressKey("2001:db8:1:2::ffff"));
    expect(addressKey("2001:db8::1")).toBe("2001:db8:0:0");
    expect(addressKey("203.0.113.7")).toBe("203.0.113.7");
  });

  it("caps the number of guests", () => {
    const full = [host, ...Array.from({ length: MAX_GUESTS }, (_, index) => guest(`g${index}`))];
    expect(refuse(full, "guest")?.code).toBe(4429);
  });

  it("sends guest messages to the host only, tagged with the guest id", () => {
    const sent = route(guest("g1"), JSON.stringify({ t: "hello", name: "Ana" }), [host, guest("g1"), guest("g2")]);
    expect(sent).toEqual({ to: "h", text: JSON.stringify({ t: "hello", name: "Ana", from: "g1" }) });
    // A guest cannot address another guest or pose as the host.
    expect(route(guest("g1"), JSON.stringify({ t: "offer", sdp: "x", to: "g2" }), [host, guest("g1"), guest("g2")])).toBeNull();
  });

  it("sends host messages to the named guest and can decline one", () => {
    const peers = [host, guest("g1"), guest("g2")];
    expect(route(host, JSON.stringify({ t: "offer", sdp: "v=0", to: "g2" }), peers)).toEqual({ to: "g2", text: JSON.stringify({ t: "offer", sdp: "v=0" }), closeTarget: false });
    expect(route(host, JSON.stringify({ t: "deny", to: "g1" }), peers)?.closeTarget).toBe(true);
    expect(route(host, JSON.stringify({ t: "offer", sdp: "v=0", to: "nobody" }), peers)).toBeNull();
  });

  it("relays only known fields and drops oversized or malformed input", () => {
    const peers = [host, guest("g1")];
    const text = JSON.stringify({ t: "answer", sdp: "v=0", evil: "<script>", name: "<b>Bo</b>" });
    expect(JSON.parse(route(guest("g1"), text, peers)!.text)).toEqual({ t: "answer", sdp: "v=0", name: "bBob", from: "g1" });
    expect(route(guest("g1"), "x".repeat(MAX_MESSAGE + 1), peers)).toBeNull();
    expect(route(guest("g1"), "not json", peers)).toBeNull();
    expect(route(guest("g1"), JSON.stringify({ t: "photo" }), peers)).toBeNull();
    expect(JSON.parse(route(guest("g1"), JSON.stringify({ t: "ice", candidate: { candidate: "c", sdpMid: "0", sdpMLineIndex: 0, extra: 1 } }), peers)!.text).candidate).toEqual({ candidate: "c", sdpMid: "0", sdpMLineIndex: 0 });
  });

  it("flags a sender that is too fast and resets after the window", () => {
    let state = { t: 0, n: 0 };
    for (let i = 0; i < RATE_LIMIT.messages; i++) state = overRate(state, 1) as typeof state;
    expect(overRate(state, 2).over).toBe(true);
    expect(overRate(state, RATE_LIMIT.windowMs + 5).over).toBe(false);
  });
});
