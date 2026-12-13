"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Copy, LogOut, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { framePhotoCount, frames, type Frame } from "@/core/frames";
import { drawPhoto, loadFrameAssets, releaseCanvas, renderStrip, type Photo } from "@/core/photo";
import { cleanCode, joinRoom, newCode, openHost, signalOrigin, validCode, type GuestState, type Info, type PeerView, type PhotoResult } from "./room";
import { useBooth } from "./use-booth";
import { maxPeople } from "./duo-compose";
import { GuestDuo, ViewSwitch, type DuoState, type View } from "./duo-photo";

const guestCountdown = 3;

async function smallStrip(frame: Frame, photos: (Photo | null)[]) {
  const canvas = document.createElement("canvas");
  try {
    const assets = await loadFrameAssets(frame).catch(() => new Map<string, HTMLImageElement>());
    renderStrip(canvas, frame, photos, 420 / Math.max(frame.canvas.width, frame.canvas.height), assets);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", .82));
  } catch {
    return null;
  } finally {
    releaseCanvas(canvas);
  }
}

// ---- Host: owns the room and keeps guests' strip up to date. ----

export function useHostSession(frame: Frame, photos: (Photo | null)[], addPhoto: (file: File) => Promise<PhotoResult>) {
  const [code, setCode] = useState<string>();
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const room = useRef<ReturnType<typeof openHost> | undefined>(undefined);
  const add = useRef(addPhoto);
  // Group photo: the guests whose duo camera is on.
  const [cameraOn, setCameraOn] = useState<string[]>([]);
  const shootRef = useRef<() => void>(() => {});
  const guests = peers.filter((peer) => peer.state === "open");
  const cameras = guests.filter((peer) => cameraOn.includes(peer.id)).slice(0, maxPeople - 1).map((peer) => peer.id);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { add.current = addPhoto; });

  // One photo at a time, so two photos cannot take the same slot.
  const place = useCallback((blob: Blob) => {
    const job = queue.current.then(() => add.current(new File([blob], "shared", { type: blob.type })));
    queue.current = job.catch(() => undefined);
    return job;
  }, []);

  const stop = useCallback(() => {
    room.current?.stop();
    room.current = undefined;
    setCode(undefined);
    setPeers([]);
    setReady(false);
    setCameraOn([]);
  }, []);

  const start = useCallback(() => {
    if (!signalOrigin || room.current) return;
    const next = newCode();
    setError("");
    setCode(next);
    room.current = openHost(next, {
      ready: () => setReady(true),
      change: setPeers,
      photo: (_id, blob) => place(blob),
      control: (id, message) => {
        if (message.t === "camera") setCameraOn((list) => [...list.filter((other) => other !== id), ...(message.on === true ? [id] : [])]);
        if (message.t === "shoot") shootRef.current();
      },
      end: (reason) => { stop(); setError(reason); },
    });
  }, [stop, place]);

  // Leaving the booth ends the session.
  useEffect(() => stop, [stop]);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    // Edits fire many times a second while a slider moves.
    const timer = setTimeout(async () => {
      const strip = await smallStrip(frame, photos);
      if (live && strip) room.current?.publish({ name: frame.name, filled: photos.filter(Boolean).length, total: framePhotoCount(frame) }, strip);
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [ready, frame, photos]);

  return { enabled: Boolean(signalOrigin), room, guests, cameras, shootRef, place, code, ready, peers, error, start, stop, approve: (id: string) => room.current?.approve(id), deny: (id: string) => room.current?.deny(id) };
}

export type HostSession = ReturnType<typeof useHostSession>;

export function SessionDialog({ session }: { session: HostSession }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  const waiting = session.peers.filter((peer) => peer.state === "pending");
  const joined = session.peers.filter((peer) => peer.state === "open");
  const link = session.code ? `${window.location.origin}/booth/?room=${session.code}` : "";

  // A new request opens the dialog so the host cannot miss it.
  const [seen, setSeen] = useState(0);
  // After a decline, later requests only show on the button, so one person cannot keep reopening it.
  const [declinedIn, setDeclinedIn] = useState<string>();
  if (waiting.length !== seen) {
    setSeen(waiting.length);
    if (waiting.length > seen && declinedIn !== session.code) setOpen(true);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* The link is also shown to copy by hand. */ }
  }

  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>
      <Users data-icon="inline-start" aria-hidden /> {session.code ? `Sharing${joined.length ? ` · ${joined.length}` : ""}${waiting.length ? ` · ${waiting.length} waiting` : ""}` : "Shared session"}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto">
        <DialogTitle>Shared session</DialogTitle>
        <DialogDescription>Friends join from their own device and their photos go into your strip. Photos travel straight between devices, never through a server.</DialogDescription>
        {session.error && <p role="alert" className="text-sm text-destructive">{session.error}</p>}
        {!session.code ? <Button onClick={session.start}><Users data-icon="inline-start" aria-hidden /> Start a session</Button> : <div className="flex flex-col gap-3">
          <div>
            <p className="eyebrow">Session code</p>
            <output className="block font-mono text-3xl font-semibold tracking-[.2em]" aria-label={`Session code ${session.code.split("").join(" ")}`}>{session.code}</output>
            <p className="status-message" role="status">{session.ready ? "Ready. Share the code or the link." : "Opening the session…"}</p>
          </div>
          <div className="flex gap-2">
            <Input readOnly value={link} aria-label="Invite link" className="h-10" onFocus={(event) => event.currentTarget.select()} />
            <Button variant="outline" onClick={copy} disabled={!session.ready}><Copy data-icon="inline-start" aria-hidden /> {copied ? "Copied" : "Copy"}</Button>
          </div>
          {waiting.map((peer) => <div key={peer.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
            <span className="min-w-0 truncate text-sm"><strong>{peer.name}</strong> wants to join</span>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => session.approve(peer.id)}>Allow</Button>
              <Button size="sm" variant="outline" onClick={() => { setDeclinedIn(session.code); session.deny(peer.id); }}>Decline</Button>
            </span>
          </div>)}
          {joined.length > 0 && <p className="text-sm text-muted-foreground">Connected: {joined.map((peer) => peer.name).join(", ")}</p>}
          <p className="text-sm text-muted-foreground">Only people you allow can join. The session ends when you stop it or leave the booth.</p>
          <Button variant="outline" onClick={session.stop}>Stop session</Button>
        </div>}
        <Separator />
        <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); if (validCode(joinCode)) router.push(`/booth/?room=${joinCode}`); }}>
          <label htmlFor="join-code" className="text-sm font-medium">Have a code? Join a friend&apos;s session</label>
          <div className="flex gap-2">
            <Input id="join-code" value={joinCode} onChange={(event) => setJoinCode(cleanCode(event.target.value))} placeholder="8 character code" autoComplete="off" autoCapitalize="characters" spellCheck={false} className="h-10 font-mono tracking-widest uppercase" />
            <Button type="submit" variant="outline" disabled={!validCode(joinCode)}>Join</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}

// ---- Guest: takes photos and sends them to the host's strip. ----

export function GuestBooth({ code }: { code: string }) {
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);
  const [state, setState] = useState<GuestState>("connecting");
  const [detail, setDetail] = useState("");
  const [info, setInfo] = useState<Info>();
  const [strip, setStrip] = useState<string>();
  const [note, setNote] = useState("");
  const room = useRef<ReturnType<typeof joinRoom> | undefined>(undefined);
  const [remote, setRemote] = useState<{ video: MediaStream; audio: MediaStream }>();
  const [duo, setDuo] = useState<DuoState>();
  const [duoPhoto, setDuoPhoto] = useState<Blob>();
  const [duoOpen, setDuoOpen] = useState(false);
  const [view, setView] = useState<View>("solo");
  const videoRef = useRef<HTMLVideoElement>(null);

  const sink = useCallback((photo: Photo) => {
    const out = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(photo.canvas.width, photo.canvas.height));
    out.width = Math.max(1, Math.round(photo.canvas.width * scale));
    out.height = Math.max(1, Math.round(photo.canvas.height * scale));
    // Drawing applies the mirror flag, so a selfie arrives the way it looked on screen.
    drawPhoto(out.getContext("2d")!, photo, 0, 0, out.width, out.height);
    releaseCanvas(photo.canvas);
    out.toBlob((blob) => {
      releaseCanvas(out);
      if (!blob) return setNote("The photo could not be sent.");
      room.current?.sendPhoto(blob);
      setNote("Photo sent.");
    }, "image/jpeg", .85);
  }, []);
  const booth = useBooth(frames[0], videoRef, () => {}, sink);
  const phase = booth.activity.phase;
  const cameraOpen = phase === "preview" || phase === "countdown";

  useEffect(() => () => {
    room.current?.leave();
    room.current = undefined;
  }, []);
  useEffect(() => () => { if (strip) URL.revokeObjectURL(strip); }, [strip]);

  function join() {
    setJoined(true);
    room.current = joinRoom(code, name.trim() || "Guest", {
      state: (next, why) => { setState(next); setDetail(why ?? ""); if (next === "ended") booth.stop(); },
      info: setInfo,
      strip: (blob) => setStrip(URL.createObjectURL(blob)),
      result: (result) => setNote(result === "added" ? "Photo added to the strip." : result === "full" ? "The strip is full." : "The host could not use that photo."),
      media: (video, audio) => setRemote({ video, audio }),
      control: (message) => { if (message.t === "duo-state") setDuo(message as unknown as DuoState); },
      duo: setDuoPhoto,
    });
  }

  function leave() {
    room.current?.leave();
    room.current = undefined;
    booth.stop();
    setJoined(false);
    setState("connecting");
    setInfo(undefined);
    setStrip(undefined);
    setNote("");
    setRemote(undefined);
    setDuo(undefined);
    setDuoPhoto(undefined);
    setDuoOpen(false);
    setView("solo");
  }

  const back = <Link className={cn(buttonVariants({ variant: "outline" }))} href="/booth/">Open your own booth</Link>;

  if (!signalOrigin || !validCode(code)) return <div className="content-page prose">
    <h1>Session unavailable</h1>
    <p>{signalOrigin ? "That code does not look right. Check it and try again." : "Shared sessions are not available here."}</p>
    {back}
  </div>;

  if (!joined || state === "ended") return <div className="content-page prose">
    <h1>{state === "ended" ? "Session ended" : "Join a shared session"}</h1>
    {state === "ended" ? <p role="alert">{detail}</p> : <>
      <p>Session <strong className="font-mono tracking-widest">{code}</strong>. The host has to let you in. Your photos go straight to the host&apos;s device.</p>
      <form className="mt-4 flex max-w-sm flex-col gap-3" onSubmit={(event) => { event.preventDefault(); join(); }}>
        <label htmlFor="guest-name" className="text-sm font-medium">Your name</label>
        <Input id="guest-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={24} placeholder="Guest" autoComplete="nickname" className="h-10" />
        <Button type="submit" size="lg">Ask to join</Button>
      </form>
    </>}
    <div className="mt-6 flex flex-wrap gap-2">{state === "ended" && <Button onClick={leave}>Try again</Button>}{back}</div>
  </div>;

  if (state !== "live") return <div className="content-page prose" role="status">
    <h1>{state === "waiting" ? "Waiting for the host" : "Connecting"}</h1>
    <p>{state === "waiting" ? "The host sees your request and has to allow it." : "Reaching the session…"}</p>
    <Button variant="outline" onClick={leave}>Cancel</Button>
  </div>;

  return <div>
    <div className="booth-heading">
      <div>
        <h1>Shared session</h1>
        <p>Take photos here. They go into {info?.name ?? "the host"}&apos;s strip.</p>
      </div>
      <Button variant="outline" onClick={leave}><LogOut data-icon="inline-start" aria-hidden /> Leave</Button>
    </div>
    <div className="booth-grid">
      <section className="studio" aria-labelledby="guest-heading"><Card className="h-full"><CardContent className="studio-body">
        <div className="studio-title"><h2 id="guest-heading">Your camera</h2><Badge variant="secondary" className="font-mono">{code}</Badge></div>
        <ViewSwitch view={view} setView={setView} dot={duoOpen} />
        {/* Hidden, never unmounted: the solo video keeps its ref, and the duo keeps its cameras and connection. */}
        <div className={view === "duo" ? "hidden" : "contents"}><div className="monitor-bezel">
          <div className="viewfinder">
            <video ref={videoRef} className={`${cameraOpen ? "active" : ""} ${booth.facing === "user" ? "mirrored" : ""}`} playsInline muted autoPlay aria-label="Live camera preview" aria-hidden={!cameraOpen} onLoadedData={() => booth.setReady(true)} />
            {!cameraOpen && <div className="viewfinder-empty"><Camera size={34} strokeWidth={1.35} aria-hidden /><span>{phase === "permission" ? "Waiting for camera permission…" : "Camera preview"}</span></div>}
            {booth.activity.phase === "countdown" && <div className="countdown" role="status" aria-label={`${booth.activity.seconds} seconds to photo`}>{booth.activity.seconds}</div>}
          </div>
        </div>
        <div className="booth-actions">
          {phase === "countdown" ? <Button onClick={booth.cancelCountdown}>Cancel countdown</Button> :
            cameraOpen ? <Button disabled={!booth.ready} onClick={() => { setNote(""); booth.capture(guestCountdown); }}><Camera data-icon="inline-start" aria-hidden /> Take photo</Button> :
            <Button disabled={phase === "permission"} onClick={() => { setDuoOpen(false); void booth.startCamera(); }}><Camera data-icon="inline-start" aria-hidden /> Open camera</Button>}
          {(cameraOpen || phase === "permission") && <Button variant="ghost" onClick={booth.stop}><CameraOff data-icon="inline-start" aria-hidden /> Close camera</Button>}
        </div>
        <p className="status-message" role="status">{booth.message || note}</p></div>
        <div className={view === "duo" ? "contents" : "hidden"}><GuestDuo room={room} remote={remote} state={duo} photo={duoPhoto} open={duoOpen} setOpen={(next) => { if (next) booth.stop(); setDuoOpen(next); }} /></div>
      </CardContent></Card></section>
      <section className="print-panel" aria-labelledby="guest-strip-heading"><Card><CardContent>
        <div className="studio-title"><h2 id="guest-strip-heading">The strip</h2>{info && <Badge variant="secondary" className="font-mono tabular-nums">{info.filled} / {info.total}</Badge>}</div>
        {/* eslint-disable-next-line @next/next/no-img-element -- a blob from the host, not a site asset */}
        {strip ? <img src={strip} alt={`${info?.name ?? "Host"} strip with ${info?.filled ?? 0} of ${info?.total ?? 0} photos`} className="mx-auto max-h-[60dvh] w-auto rounded shadow-md" /> : <p className="status-message">Waiting for the host&apos;s strip…</p>}
      </CardContent></Card></section>
    </div>
  </div>;
}
