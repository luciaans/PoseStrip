"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Camera, CameraOff, Download, Mic, MicOff, Users } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Frame } from "@/core/frames";
import { drawDuo } from "./duo-compose";
import type { joinRoom } from "./room";
import type { HostSession } from "./shared-session";
import { cameraMessage } from "./use-booth";

// What the host tells the guest. `combined` means both cameras are in the picture.
export type DuoState = { t: "duo-state"; combined: boolean; countdown: number; aspect: number };

// The front camera and microphone of this device. They close when the component unmounts or `open` turns false.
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
        const video = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };
        // Without a usable microphone the photo still works, only the talking does not.
        media = await navigator.mediaDevices.getUserMedia({ video, audio: { echoCancellation: true, noiseSuppression: true } })
          .catch(() => navigator.mediaDevices.getUserMedia({ video, audio: false }));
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

// Sends the microphone while the camera is open. Muting keeps the track, so it needs no new connection.
function useVoice(stream: MediaStream | null, send: (track: MediaStreamTrack | null) => void) {
  const [muted, setMuted] = useState(false);
  const track = stream?.getAudioTracks()[0];
  const sender = useRef(send);
  useEffect(() => { sender.current = send; });
  useEffect(() => {
    if (!track) return;
    const link = sender.current;
    link(track);
    return () => link(null);
  }, [track]);
  useEffect(() => { for (const item of stream?.getAudioTracks() ?? []) item.enabled = !muted; }, [stream, muted]);
  return { available: Boolean(track), muted, toggle: () => setMuted((value) => !value) };
}

// The other person's voice. `unlock` retries playback after a tap, for browsers that block sound before one.
function Voice({ stream, unlock }: { stream: MediaStream | null | undefined; unlock: unknown }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    if (audio.srcObject !== (stream ?? null)) audio.srcObject = stream ?? null;
    if (stream) void audio.play().catch(() => { /* Retried when the duo camera opens. */ });
  }, [stream, unlock]);
  return <audio ref={ref} data-testid="duo-voice" />;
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
  me: "host" | "guest";
  open: boolean;
  setOpen: (open: boolean) => void;
  opening: boolean;
  live: boolean;
  combined: boolean;
  aspect: number;
  countdown: number;
  shoot: () => void;
  message: string;
  voice: ReturnType<typeof useVoice>;
  photo: Blob | undefined;
  children: ReactNode;
};

function DuoCard({ me, open, setOpen, opening, live, combined, aspect, countdown, shoot, message, voice, photo, children }: CardProps) {
  const url = useObjectUrl(photo);
  return <section className="mt-5" aria-labelledby="duo-heading"><Card className="max-[690px]:[--card-spacing:--spacing(2.5)]"><CardContent>
    <div className="studio-title"><h2 id="duo-heading">Duo photo</h2></div>
    <p className="mb-4 text-[0.83rem] text-muted-foreground">Both of you in one picture, side by side. Each shot fills the next slot of the strip. You can talk while your duo cameras are open.</p>
    <div className="booth-grid items-stretch">
      <div className="min-w-0">
        <div className="monitor-bezel">
          <div className="monitor-bar" aria-hidden>
            <span className={cn("monitor-status", live && "live")}>{live ? "● LIVE" : "○ STANDBY"}</span>
            <span>{me === "host" ? "YOU | FRIEND" : "FRIEND | YOU"}</span>
          </div>
          <div className={cn("relative grid place-items-center overflow-hidden rounded-[3px] bg-[#222226]", !combined && "aspect-[16/10] max-[690px]:aspect-[4/3]")} style={combined ? { aspectRatio: aspect } : undefined}>
            {children}
            <span className="reticle reticle-tl" aria-hidden />
            <span className="reticle reticle-tr" aria-hidden />
            <span className="reticle reticle-bl" aria-hidden />
            <span className="reticle reticle-br" aria-hidden />
            {(!open || opening) && <div className="viewfinder-empty px-6"><Users size={34} strokeWidth={1.35} aria-hidden />
              <span>{opening ? "Opening your camera…" : "Open your duo camera to start."}</span></div>}
            {countdown > 0 && <div className="countdown absolute" role="status" aria-label={`${countdown} seconds to photo`}>{countdown}</div>}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {open ? <Button variant="ghost" size="lg" className="grow sm:grow-0" onClick={() => setOpen(false)}><CameraOff data-icon="inline-start" aria-hidden /> Close duo camera</Button>
            : <Button size="lg" className="flex-1 basis-48" disabled={opening} onClick={() => setOpen(true)}><Users data-icon="inline-start" aria-hidden /> Open duo camera</Button>}
          {voice.available && <Button variant="outline" size="lg" aria-pressed={voice.muted} onClick={voice.toggle}>{voice.muted ? <MicOff data-icon="inline-start" aria-hidden /> : <Mic data-icon="inline-start" aria-hidden />} {voice.muted ? "Unmute" : "Mute"}</Button>}
          <Button size="lg" variant={open ? "default" : "outline"} className={cn(open && "-order-1 flex-1 basis-48")} disabled={!combined || countdown > 0} onClick={shoot}><Camera data-icon="inline-start" aria-hidden /> Take duo photo</Button>
        </div>
        <p className="status-message empty:mt-0 empty:min-h-0" role="status">{message}</p>
        {open && !opening && !voice.available && <p className="status-message">No microphone. Your friend cannot hear you.</p>}
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="studio-title"><h3>Your shot</h3></div>
        <div className="strip-stage flex-1 content-center gap-3 p-4 max-[690px]:min-h-40">
          {url ? <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a blob made in the browser */}
            <img key={url} src={url} alt="Your duo photo" className="h-auto max-h-[50dvh] w-full rounded object-contain shadow-md animate-in fade-in zoom-in-95 duration-300" />
            <a className={cn(buttonVariants({ size: "lg" }), "w-full max-w-xs")} href={url} download="posestrip-duo.png"><Download data-icon="inline-start" aria-hidden /> Download duo photo</a>
          </> : <p className="max-w-52 text-center text-[0.83rem] text-muted-foreground">Your duo photo will appear here.</p>}
        </div>
      </div>
    </div>
  </CardContent></Card></section>;
}

export function HostDuo({ session, frame, open, setOpen }: { session: HostSession; frame: Frame; open: boolean; setOpen: (open: boolean) => void }) {
  const { room, partner, partnerCamera, shootRef, place } = session;
  const slot = frame.slots[0];
  const aspect = (slot.w * frame.canvas.width) / (slot.h * frame.canvas.height);
  const { stream, error } = useDuoCamera(open);
  const [countdown, setCountdown] = useState(0);
  const [photo, setPhoto] = useState<Blob>();
  const [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const ownVideo = useRef<HTMLVideoElement>(null);
  const otherVideo = useRef<HTMLVideoElement>(null);
  const combined = Boolean(stream && partnerCamera);
  const voice = useVoice(stream, (track) => room.current?.sendVoice(track));
  const [partnerVoice, setPartnerVoice] = useState<MediaStream | null>(null);

  useEffect(() => {
    const media = partner ? room.current?.partnerMedia(partner) : null;
    if (otherVideo.current) show(otherVideo.current, media?.video ?? null);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the tracks come from the connection, which lives in a ref
    setPartnerVoice(media?.audio ?? null);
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
    let next = 0;
    const tick = () => {
      const target = canvas.current;
      const own = ownVideo.current;
      const other = otherVideo.current;
      if (target && own && other) {
        drawDuo(target, aspect, own, partnerCamera && other.videoWidth > 0 ? other : undefined);
      }
      next = requestAnimationFrame(tick);
    };
    next = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(next);
  }, [stream, partnerCamera, aspect]);

  // Both screens follow this message, including a guest who has just joined.
  const peerCount = session.peers.filter((peer) => peer.state === "open").length;
  useEffect(() => {
    room.current?.broadcast({ t: "duo-state", combined, countdown, aspect } satisfies DuoState);
  }, [room, combined, countdown, aspect, peerCount]);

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
        void place(blob).then((result) => setNote(result === "added" ? "Added to the strip." : result === "full" ? "The strip is full. Remove a photo to add more." : "The photo could not go into the strip."));
      }, "image/png");
    }, 1000);
    return () => clearTimeout(timer);
  }, [room, countdown, combined, place]);

  const message = error || note
    || (!partner ? "Waiting for your friend to join."
      : !partnerCamera ? "Waiting for your friend to open their duo camera."
      : !stream ? "Your friend is ready. Open your duo camera." : "");

  return <DuoCard me="host" open={open} setOpen={setOpen} opening={open && !stream && !error} live={Boolean(stream)} combined={combined} aspect={aspect} countdown={countdown} shoot={() => shootRef.current()} message={message} voice={voice} photo={photo}>
    <Voice stream={partnerVoice} unlock={stream} />
    <Video stream={stream} videoRef={ownVideo} className="sr-only" />
    <video ref={otherVideo} className="sr-only" playsInline muted aria-hidden />
    <canvas ref={canvas} className={cn("absolute inset-0 size-full object-contain", !stream && "hidden")} role="img" aria-label="Duo photo preview" />
  </DuoCard>;
}

export function GuestDuo({ room, remote, state, photo, open, setOpen }: { room: RefObject<ReturnType<typeof joinRoom> | undefined>; remote: { video: MediaStream; audio: MediaStream } | undefined; state: DuoState | undefined; photo: Blob | undefined; open: boolean; setOpen: (open: boolean) => void }) {
  const { stream, error } = useDuoCamera(open);
  const combined = Boolean(state?.combined && stream);
  const voice = useVoice(stream, (track) => room.current?.sendVoice(track));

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

  return <DuoCard me="guest" open={open} setOpen={setOpen} opening={open && !stream && !error} live={Boolean(stream)} combined={combined} aspect={state?.aspect ?? 4 / 3} countdown={state?.countdown ?? 0} shoot={() => room.current?.send({ t: "shoot" })} message={message} voice={voice} photo={photo}>
    <Voice stream={remote?.audio} unlock={stream} />
    {stream && <>
      <Video stream={remote?.video} className={cn("absolute inset-0 size-full object-contain", !combined && "hidden")} label="Duo photo preview" />
      {!combined && <Video stream={stream} className="absolute inset-0 size-full -scale-x-100 object-contain" label="Your duo camera" />}
    </>}
  </DuoCard>;
}
