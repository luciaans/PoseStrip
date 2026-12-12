"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Camera, CameraOff, Download, Users } from "lucide-react";
import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { createCompositor, loadSegmenter } from "./duo-compose";
import type { joinRoom } from "./room";
import type { HostSession } from "./shared-session";
import { cameraMessage } from "./use-booth";

type Who = "host" | "guest";
// What the host tells the guest. `combined` means both cameras are in the picture.
export type DuoState = { t: "duo-state"; background: Who; combined: boolean; countdown: number };

// The front camera of this device. It closes when the component unmounts or `open` turns false.
function useDuoCamera(open: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let live = true;
    let media: MediaStream | undefined;
    void (async () => {
      setError("");
      try {
        if (!navigator.mediaDevices?.getUserMedia) return setError("This browser cannot open a camera. Use a current browser over HTTPS.");
        media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (live) setStream(media);
        else media.getTracks().forEach((track) => track.stop());
      } catch (reason) {
        if (live) setError(cameraMessage(reason).replace(/ (or upload photos|You can upload photos instead)\.?/i, "."));
      }
    })();
    return () => {
      live = false;
      media?.getTracks().forEach((track) => track.stop());
      setStream(null);
    };
  }, [open]);
  return { stream, error };
}

// The videos that feed the canvas are hidden. Chrome pauses hidden `autoplay` videos, but not ones started with play().
function show(video: HTMLVideoElement, stream: MediaStream | null) {
  video.srcObject = stream;
  if (stream) void video.play().catch(() => { /* Replaced by another stream before it started. */ });
}

function Video({ stream, videoRef, className, label }: { stream: MediaStream | null | undefined; videoRef?: RefObject<HTMLVideoElement | null>; className: string; label?: string }) {
  const own = useRef<HTMLVideoElement>(null);
  const ref = videoRef ?? own;
  useEffect(() => {
    if (ref.current) show(ref.current, stream ?? null);
  }, [ref, stream]);
  return <video ref={ref} className={className} playsInline muted aria-label={label} aria-hidden={!label} />;
}

function useObjectUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL has to be created and revoked with the blob
    setUrl(next);
    return () => { URL.revokeObjectURL(next); setUrl(undefined); };
  }, [blob]);
  return url;
}

type CardProps = {
  me: Who;
  open: boolean;
  setOpen: (open: boolean) => void;
  opening: boolean;
  background: Who;
  choose: (who: Who) => void;
  combined: boolean;
  countdown: number;
  shoot: () => void;
  message: string;
  photo: Blob | undefined;
  children: ReactNode;
};

function DuoCard({ me, open, setOpen, opening, background, choose, combined, countdown, shoot, message, photo, children }: CardProps) {
  const url = useObjectUrl(photo);
  const other: Who = me === "host" ? "guest" : "host";
  return <section className="mt-5" aria-labelledby="duo-heading"><Card><CardContent>
    <div className="studio-title"><h2 id="duo-heading">Duo photo</h2></div>
    <p className="status-message">Both of you in one picture: one camera is the background, the other person is cut out and placed on top.</p>
    <div className="monitor-bezel mx-auto max-w-2xl">
      <div className="relative grid min-h-52 place-items-center overflow-hidden rounded-[3px] bg-[#222226]">
        {children}
        {!open && <p className="p-6 text-center text-sm text-zinc-400">Open your duo camera to start.</p>}
        {countdown > 0 && <div className="countdown absolute" role="status" aria-label={`${countdown} seconds to photo`}>{countdown}</div>}
      </div>
    </div>
    <div className="booth-actions">
      {open ? <Button variant="ghost" onClick={() => setOpen(false)}><CameraOff data-icon="inline-start" aria-hidden /> Close duo camera</Button>
        : <Button disabled={opening} onClick={() => setOpen(true)}><Users data-icon="inline-start" aria-hidden /> Open duo camera</Button>}
      <Button variant={background === me ? "default" : "outline"} aria-pressed={background === me} onClick={() => choose(me)}>Use my background</Button>
      <Button variant={background === other ? "default" : "outline"} aria-pressed={background === other} onClick={() => choose(other)}>Use their background</Button>
      <Button disabled={!combined || countdown > 0} onClick={shoot}><Camera data-icon="inline-start" aria-hidden /> Take duo photo</Button>
    </div>
    <p className="status-message" role="status">{message}</p>
    {url && <div className="flex flex-col items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- a blob made in the browser */}
      <img src={url} alt="Your duo photo" className="max-h-[60dvh] w-auto max-w-full rounded shadow-md" />
      <a className={cn(buttonVariants({ variant: "outline" }))} href={url} download="posestrip-duo.png"><Download data-icon="inline-start" aria-hidden /> Download duo photo</a>
    </div>}
  </CardContent></Card></section>;
}

export function HostDuo({ session, open, setOpen }: { session: HostSession; open: boolean; setOpen: (open: boolean) => void }) {
  const { room, partner, partnerCamera, background, setBackground, shootRef } = session;
  const { stream, error } = useDuoCamera(open);
  const [segmenter, setSegmenter] = useState<ImageSegmenter>();
  const [failed, setFailed] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [photo, setPhoto] = useState<Blob>();
  const [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const ownVideo = useRef<HTMLVideoElement>(null);
  const otherVideo = useRef<HTMLVideoElement>(null);
  const combined = Boolean(stream && partnerCamera && segmenter);

  // Loaded once, when the host opens a room.
  useEffect(() => {
    let live = true;
    let loaded: ImageSegmenter | undefined;
    loadSegmenter().then((next) => {
      loaded = next;
      if (live) setSegmenter(next);
      else next.close();
    }, () => { if (live) setFailed(true); });
    return () => { live = false; loaded?.close(); };
  }, []);

  useEffect(() => {
    if (otherVideo.current) show(otherVideo.current, partner ? room.current?.partnerVideo(partner) ?? null : null);
  }, [room, partner]);

  // The guest sees exactly what is on this canvas.
  useEffect(() => {
    const target = canvas.current;
    if (!stream || !target) return;
    const link = room.current;
    const captured = target.captureStream(30);
    link?.sendVideo(captured.getVideoTracks()[0]);
    return () => {
      link?.sendVideo(null);
      captured.getTracks().forEach((track) => track.stop());
    };
  }, [room, stream]);

  useEffect(() => {
    if (!stream) return;
    const draw = createCompositor();
    let frame = 0;
    const tick = () => {
      const target = canvas.current;
      const own = ownVideo.current;
      const other = otherVideo.current;
      if (target && own && other) {
        const both = partnerCamera && other.videoWidth > 0;
        const back = both && background === "guest" ? other : own;
        draw(target, back, both ? (back === own ? other : own) : undefined, segmenter);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [stream, segmenter, background, partnerCamera]);

  // Both screens follow this message, including a guest who has just joined.
  const peerCount = session.peers.filter((peer) => peer.state === "open").length;
  useEffect(() => {
    room.current?.broadcast({ t: "duo-state", background, combined, countdown } satisfies DuoState);
  }, [room, background, combined, countdown, peerCount]);

  useEffect(() => {
    shootRef.current = () => {
      if (combined && !countdown) { setNote(""); setCountdown(3); }
    };
    return () => { shootRef.current = () => {}; };
  }, [shootRef, combined, countdown]);

  useEffect(() => {
    if (!countdown) return;
    const timer = setTimeout(() => {
      if (!combined) return setCountdown(0);
      if (countdown > 1) return setCountdown(countdown - 1);
      setCountdown(0);
      canvas.current?.toBlob((blob) => {
        if (!blob) return setNote("The photo could not be saved. Try again.");
        setPhoto(blob);
        room.current?.sendDuo(blob);
      }, "image/png");
    }, 1000);
    return () => clearTimeout(timer);
  }, [room, countdown, combined]);

  const message = error || note
    || (failed ? "Background removal could not load. Check your connection and start the session again."
      : !segmenter ? "Loading background removal…"
      : !partner ? "Waiting for your friend to join."
      : !partnerCamera ? "Waiting for your friend to open their duo camera."
      : !stream ? "Your friend is ready. Open your duo camera." : "");

  return <DuoCard me="host" open={open} setOpen={setOpen} opening={open && !stream && !error} background={background} choose={setBackground} combined={combined} countdown={countdown} shoot={() => shootRef.current()} message={message} photo={photo}>
    <Video stream={stream} videoRef={ownVideo} className="sr-only" />
    <video ref={otherVideo} className="sr-only" playsInline muted aria-hidden />
    <canvas ref={canvas} className={cn("h-auto max-h-[60dvh] w-auto max-w-full", !stream && "hidden")} role="img" aria-label="Duo photo preview" />
  </DuoCard>;
}

export function GuestDuo({ room, remote, state, photo, open, setOpen }: { room: RefObject<ReturnType<typeof joinRoom> | undefined>; remote: MediaStream | undefined; state: DuoState | undefined; photo: Blob | undefined; open: boolean; setOpen: (open: boolean) => void }) {
  const { stream, error } = useDuoCamera(open);
  const combined = Boolean(state?.combined && stream);

  useEffect(() => {
    if (!stream) return;
    const link = room.current;
    link?.sendVideo(stream.getVideoTracks()[0]);
    link?.send({ t: "camera", on: true });
    return () => {
      link?.sendVideo(null);
      link?.send({ t: "camera", on: false });
    };
  }, [room, stream]);

  const message = error || (!stream ? "" : !state?.combined ? "Waiting for the host's duo camera. Until then you see only yourself." : "");

  return <DuoCard me="guest" open={open} setOpen={setOpen} opening={open && !stream && !error} background={state?.background ?? "host"} choose={(who) => room.current?.send({ t: "background", who })} combined={combined} countdown={state?.countdown ?? 0} shoot={() => room.current?.send({ t: "shoot" })} message={message} photo={photo}>
    {stream && <>
      <Video stream={remote} className={cn("max-h-[60dvh] w-full object-contain", !combined && "hidden")} label="Duo photo preview" />
      {!combined && <Video stream={stream} className="max-h-[60dvh] w-full -scale-x-100 object-contain" label="Your duo camera" />}
    </>}
  </DuoCard>;
}
