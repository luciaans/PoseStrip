// Shared sessions. The host's browser keeps the strip. Guests send it photos over a WebRTC data channel,
// and both sides send camera video and voice for the duo photo. Both are encrypted end to end. The signal server
// (workers/signal) only introduces the browsers.

const configured = process.env.NEXT_PUBLIC_SIGNAL_URL;
function origin() {
  if (!configured) return;
  try {
    const url = new URL(configured);
    const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if ((url.protocol === "https:" || (local && url.protocol === "http:")) && !url.username && !url.password) return url.origin;
  } catch { /* Shared sessions stay off until a valid signal URL is configured. */ }
}
export const signalOrigin = origin();

// Same 32 characters as the worker's CODE rule. No I, O, 0 or 1, so a code is easy to read out loud.
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => alphabet[byte % alphabet.length]).join("");
export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
export const validCode = (text: string) => /^[A-HJ-NP-Z2-9]{8}$/.test(text);

const iceServers = [{ urls: "stun:stun.cloudflare.com:3478" }];
const chunkSize = 16 * 1024;
const maxPhotoBytes = 3 * 1024 * 1024;
const maxStripBytes = 1024 * 1024;
// A duo photo is a PNG of at most 1280px on its long side.
const maxDuoBytes = 8 * 1024 * 1024;

export type Info = { name: string; filled: number; total: number };
export type PhotoResult = "added" | "full" | "invalid";
export type PeerView = { id: string; name: string; state: "pending" | "open" };

// ---- Sending and receiving an image in pieces: a JSON header, then raw chunks. ----

type ImageKind = "photo" | "strip" | "duo";

// One image at a time per channel. Two images with interleaved chunks would break the receiver.
const sending = new WeakMap<RTCDataChannel, Promise<void>>();
function sendBlob(channel: RTCDataChannel, kind: ImageKind, blob: Blob) {
  const next = (sending.get(channel) ?? Promise.resolve()).then(() => sendChunks(channel, kind, blob)).catch(() => {});
  sending.set(channel, next);
  return next;
}

async function sendChunks(channel: RTCDataChannel, kind: ImageKind, blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (channel.readyState !== "open") return;
  channel.send(JSON.stringify({ t: kind, size: bytes.length }));
  for (let at = 0; at < bytes.length; at += chunkSize) {
    // shortcut: polling instead of the bufferedamountlow event, fine for images of a few hundred KB.
    while (channel.bufferedAmount > 1 << 20) await new Promise((resolve) => setTimeout(resolve, 20));
    if (channel.readyState !== "open") return;
    channel.send(bytes.subarray(at, at + chunkSize));
  }
}

type Control = { t: string; [key: string]: unknown };

// Returns a message handler. `limits` says how large each kind of image may be. Anything unexpected makes it call `fail`.
function receiver(limits: Partial<Record<ImageKind, number>>, handlers: { image(kind: ImageKind, blob: Blob): void; control(message: Control): void; fail(): void }) {
  let current: { kind: ImageKind; size: number; got: number; parts: ArrayBuffer[] } | null = null;
  return (data: unknown) => {
    if (typeof data === "string") {
      let message: Control;
      try { message = JSON.parse(data); } catch { return handlers.fail(); }
      if (!message || typeof message.t !== "string") return handlers.fail();
      if (message.t === "photo" || message.t === "strip" || message.t === "duo") {
        const limit = limits[message.t];
        const size = message.size;
        if (current || !limit || typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > limit) return handlers.fail();
        current = { kind: message.t, size, got: 0, parts: [] };
        return;
      }
      return handlers.control(message);
    }
    // Empty chunks never complete an image, so a flood of them would only grow the list.
    if (!(data instanceof ArrayBuffer) || !data.byteLength || !current) return handlers.fail();
    current.got += data.byteLength;
    if (current.got > current.size) return handlers.fail();
    current.parts.push(data);
    if (current.got === current.size) {
      const done = current;
      current = null;
      handlers.image(done.kind, new Blob(done.parts, { type: done.kind === "duo" ? "image/png" : "image/jpeg" }));
    }
  };
}

function open(code: string, role: "host" | "guest") {
  return new WebSocket(`${signalOrigin!.replace(/^http/, "ws")}/room/${code}?role=${role}`);
}

// ---- Host ----

export type HostEvents = {
  ready(): void;
  change(peers: PeerView[]): void;
  photo(id: string, blob: Blob): Promise<PhotoResult>;
  control(id: string, message: Control): void;
  end(reason: string): void;
};

type HostPeer = { name: string; state: "pending" | "open"; pc?: RTCPeerConnection; channel?: RTCDataChannel; video?: RTCRtpTransceiver; audio?: RTCRtpTransceiver; queued: RTCIceCandidateInit[] };

const endReasons: Record<number, string> = { 4409: "That code is already in use. Start again.", 4410: "The session expired.", 4400: "The session could not start.", 1008: "The session was closed for sending too many messages." };

export function openHost(code: string, events: HostEvents) {
  const socket = open(code, "host");
  const peers = new Map<string, HostPeer>();
  let latest: { info: Info; strip: Blob } | undefined;
  let voice: MediaStreamTrack | null = null;
  let outgoing: MediaStreamTrack | null = null;
  let closed = false;

  const view = () => events.change([...peers].map(([id, peer]) => ({ id, name: peer.name, state: peer.state })));
  const send = (message: object) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };

  // Guests are connected only to the host, so the host mixes for each one: its own voice plus the other guests'.
  let mixer: AudioContext | undefined;
  const wires: AudioNode[] = [];
  function routeVoices() {
    for (const node of wires.splice(0)) node.disconnect();
    const talking = [...peers.values()].filter((peer) => peer.audio);
    for (const peer of talking) {
      let track = voice;
      if (talking.length > 1) {
        mixer ??= new AudioContext();
        void mixer.resume();
        const out = mixer.createMediaStreamDestination();
        for (const source of [voice, ...talking.filter((other) => other !== peer).map((other) => other.audio!.receiver.track)]) {
          if (!source) continue;
          const node = mixer.createMediaStreamSource(new MediaStream([source]));
          node.connect(out);
          wires.push(node);
        }
        track = out.stream.getAudioTracks()[0];
      }
      void peer.audio!.sender.replaceTrack(track).catch(() => {});
    }
  }

  function drop(id: string) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    peer.channel?.close();
    peer.pc?.close();
    routeVoices();
    view();
  }

  function push(peer: HostPeer) {
    if (!latest || peer.channel?.readyState !== "open") return;
    peer.channel.send(JSON.stringify({ t: "info", ...latest.info }));
    void sendBlob(peer.channel, "strip", latest.strip);
  }

  async function approve(id: string) {
    const peer = peers.get(id);
    if (!peer || peer.pc) return;
    const pc = new RTCPeerConnection({ iceServers });
    const channel = pc.createDataChannel("posestrip");
    channel.binaryType = "arraybuffer";
    peer.pc = pc;
    peer.channel = channel;
    // Video is in the first offer, so cameras can start and stop later without a new offer.
    peer.video = pc.addTransceiver("video", { direction: "sendrecv" });
    peer.audio = pc.addTransceiver("audio", { direction: "sendrecv" });
    void peer.video.sender.replaceTrack(outgoing);
    routeVoices();
    pc.onicecandidate = ({ candidate }) => { if (candidate) send({ t: "ice", to: id, candidate: candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") drop(id); };
    channel.onopen = () => { peer.state = "open"; view(); push(peer); };
    channel.onclose = () => drop(id);
    channel.onmessage = ({ data }) => receive(data);
    const receive = receiver({ photo: maxPhotoBytes }, {
      image: (_kind, blob) => {
        void events.photo(id, blob).then((result) => { if (channel.readyState === "open") channel.send(JSON.stringify({ t: "result", result })); });
      },
      control: (message) => events.control(id, message),
      fail: () => drop(id),
    });
    await pc.setLocalDescription(await pc.createOffer());
    send({ t: "offer", to: id, sdp: pc.localDescription!.sdp });
  }

  socket.onmessage = async ({ data }) => {
    let message: { t?: string; from?: string; name?: string; sdp?: string; candidate?: RTCIceCandidateInit };
    try { message = JSON.parse(String(data)); } catch { return; }
    const id = message.from ?? "";
    try {
      if (message.t === "welcome") return events.ready();
      if (message.t === "hello" && id && !peers.has(id)) {
        peers.set(id, { name: message.name?.trim() || "Guest", state: "pending", queued: [] });
        return view();
      }
      const peer = peers.get(id);
      if (!peer) return;
      if (message.t === "left") return drop(id);
      // Nothing from an unapproved guest is stored. A real guest answers only after the offer.
      if (!peer.pc) return;
      if (message.t === "answer" && message.sdp) {
        await peer.pc.setRemoteDescription({ type: "answer", sdp: message.sdp });
        for (const candidate of peer.queued.splice(0)) await peer.pc.addIceCandidate(candidate);
      }
      if (message.t === "ice" && message.candidate) {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(message.candidate);
        else if (peer.queued.length < 50) peer.queued.push(message.candidate);
      }
    } catch { drop(id); }
  };
  socket.onclose = ({ code: status }) => {
    if (closed) return;
    stop();
    events.end(endReasons[status] ?? "The connection to the session service was lost.");
  };

  function stop() {
    closed = true;
    for (const id of [...peers.keys()]) drop(id);
    void mixer?.close();
    mixer = undefined;
    socket.close();
  }

  return {
    approve: (id: string) => void approve(id).catch(() => drop(id)),
    deny(id: string) { send({ t: "deny", to: id }); peers.delete(id); view(); },
    // Everyone connected sees the same strip image and counts.
    publish(info: Info, strip: Blob) {
      latest = { info, strip };
      for (const peer of peers.values()) push(peer);
    },
    // ---- Duo photo ----
    guestMedia(id: string) {
      const peer = peers.get(id);
      return peer?.video && peer.audio ? { video: new MediaStream([peer.video.receiver.track]), audio: new MediaStream([peer.audio.receiver.track]) } : null;
    },
    sendVideo(track: MediaStreamTrack | null) {
      outgoing = track;
      for (const peer of peers.values()) void peer.video?.sender.replaceTrack(track).catch(() => {});
    },
    sendVoice(track: MediaStreamTrack | null) {
      voice = track;
      routeVoices();
    },
    broadcast(message: (id: string) => Control) {
      for (const [id, peer] of peers) if (peer.channel?.readyState === "open") peer.channel.send(JSON.stringify(message(id)));
    },
    sendDuo(blob: Blob) {
      for (const peer of peers.values()) if (peer.channel?.readyState === "open" && blob.size <= maxDuoBytes) void sendBlob(peer.channel, "duo", blob);
    },
    stop,
  };
}

// ---- Guest ----

export type GuestState = "connecting" | "waiting" | "live" | "ended";
export type GuestEvents = {
  state(state: GuestState, detail?: string): void;
  info(info: Info): void;
  strip(blob: Blob): void;
  result(result: PhotoResult): void;
  media(video: MediaStream, audio: MediaStream): void;
  control(message: Control): void;
  duo(blob: Blob): void;
};

const guestReasons: Record<number, string> = {
  4404: "No session with that code. Check the code and try again.",
  4429: "That session is full.",
  4403: "The host declined your request.",
  4410: "The host ended the session.",
  1008: "The connection was closed for sending too many messages.",
};

export function joinRoom(code: string, name: string, events: GuestEvents) {
  const socket = open(code, "guest");
  let pc: RTCPeerConnection | undefined;
  let channel: RTCDataChannel | undefined;
  let video: RTCRtpSender | undefined;
  let audio: RTCRtpSender | undefined;
  let outgoing: MediaStreamTrack | null = null;
  let voice: MediaStreamTrack | null = null;
  const queued: RTCIceCandidateInit[] = [];
  let finished = false;

  function end(detail: string) {
    if (finished) return;
    finished = true;
    events.state("ended", detail);
    pc?.close();
    socket.close();
  }
  const send = (message: object) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
  events.state("connecting");

  socket.onmessage = async ({ data }) => {
    let message: { t?: string; sdp?: string; candidate?: RTCIceCandidateInit };
    try { message = JSON.parse(String(data)); } catch { return; }
    try {
      if (message.t === "welcome") {
        send({ t: "hello", name });
        return events.state("waiting");
      }
      if (message.t === "offer" && message.sdp && !pc) {
        const connection = new RTCPeerConnection({ iceServers });
        pc = connection;
        connection.onicecandidate = ({ candidate }) => { if (candidate) send({ t: "ice", candidate: candidate.toJSON() }); };
        connection.onconnectionstatechange = () => { if (connection.connectionState === "failed") end("Could not connect to the host. These two networks could not connect directly. Try again, turn off any VPN, or switch to another Wi-Fi or mobile data."); };
        connection.ondatachannel = ({ channel: opened }) => {
          channel = opened;
          opened.binaryType = "arraybuffer";
          const receive = receiver({ strip: maxStripBytes, duo: maxDuoBytes }, {
            image: (kind, blob) => kind === "duo" ? events.duo(blob) : events.strip(blob),
            control: (control) => {
              events.control(control);
              if (control.t === "info" && typeof control.name === "string" && typeof control.filled === "number" && typeof control.total === "number") {
                events.info({ name: control.name, filled: control.filled, total: control.total });
              }
              if (control.t === "result" && (control.result === "added" || control.result === "full" || control.result === "invalid")) events.result(control.result);
            },
            fail: () => end("The host sent unexpected data. The session was closed."),
          });
          opened.onmessage = ({ data: payload }) => receive(payload);
          opened.onopen = () => events.state("live");
          opened.onclose = () => end("The host ended the session.");
        };
        await connection.setRemoteDescription({ type: "offer", sdp: message.sdp });
        for (const candidate of queued.splice(0)) await connection.addIceCandidate(candidate);
        const find = (kind: string) => connection.getTransceivers().find((item) => item.receiver.track.kind === kind);
        const picture = find("video");
        const sound = find("audio");
        if (picture && sound) {
          picture.direction = sound.direction = "sendrecv";
          video = picture.sender;
          audio = sound.sender;
          await video.replaceTrack(outgoing);
          await audio.replaceTrack(voice);
          events.media(new MediaStream([picture.receiver.track]), new MediaStream([sound.receiver.track]));
        }
        await connection.setLocalDescription(await connection.createAnswer());
        send({ t: "answer", sdp: connection.localDescription!.sdp });
      }
      if (message.t === "ice" && message.candidate) {
        if (pc?.remoteDescription) await pc.addIceCandidate(message.candidate);
        else queued.push(message.candidate);
      }
    } catch { end("Could not connect to the host."); }
  };
  socket.onclose = ({ code: status }) => {
    // After the connection is up the signal server is no longer needed.
    if (channel?.readyState === "open") return;
    end(guestReasons[status] ?? "Could not reach the session service.");
  };
  socket.onerror = () => { /* onclose follows and reports it. */ };

  return {
    live: () => channel?.readyState === "open",
    sendVideo(track: MediaStreamTrack | null) {
      outgoing = track;
      void video?.replaceTrack(track).catch(() => {});
    },
    sendVoice(track: MediaStreamTrack | null) {
      voice = track;
      void audio?.replaceTrack(track).catch(() => {});
    },
    send: (message: Control) => { if (channel?.readyState === "open") channel.send(JSON.stringify(message)); },
    sendPhoto: (blob: Blob) => { if (channel?.readyState === "open" && blob.size <= maxPhotoBytes) void sendBlob(channel, "photo", blob); },
    leave: () => { finished = true; pc?.close(); socket.close(); },
  };
}
