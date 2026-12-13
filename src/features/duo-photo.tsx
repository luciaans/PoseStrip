"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { Camera, CameraOff, Download, Mic, MicOff, Users } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { Frame } from "@/core/frames";
import { cells, drawDuo, maxPeople, swap, type Layout } from "./duo-compose";
import type { joinRoom } from "./room";
import type { HostSession } from "./shared-session";
import { cameraMessage } from "./use-booth";

// What the host tells a guest. `combined` means the picture has at least two people. `full` means this guest does not fit.
export type DuoState = { t: "duo-state"; combined: boolean; countdown: number; aspect: number; people: number; full: boolean };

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

// One connected guest: its camera feeds the canvas and its voice plays here.
function Feeder({ id, room, videos, unlock }: { id: string; room: HostSession["room"]; videos: Map<string, HTMLVideoElement>; unlock: unknown }) {
  const video = useRef<HTMLVideoElement>(null);
  const [voice, setVoice] = useState<MediaStream | null>(null);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const media = room.current?.guestMedia(id);
    show(element, media?.video ?? null);
    videos.set(id, element);
    setVoice(media?.audio ?? null);
    return () => { videos.delete(id); };
  }, [id, room, videos]);
  return <>
    <video ref={video} className="sr-only" playsInline muted aria-hidden />
    <Voice stream={voice} unlock={unlock} />
  </>;
}

const layouts: [Layout, string][] = [["grid", "Grid"], ["columns", "Side by side"], ["rows", "Stacked"]];

// Who stands where. The preview can be dragged too; these buttons also work with a keyboard.
function Arrange({ names, layout, setLayout, move }: { names: string[]; layout: Layout; setLayout: (layout: Layout) => void; move: (a: number, b: number) => void }) {
  const [picked, setPicked] = useState<number>();
  function pick(index: number) {
    if (picked === undefined) return setPicked(index);
    if (picked !== index) move(picked, index);
    setPicked(undefined);
  }
  return <div className="mt-3 flex flex-col gap-2">
    <ToggleGroup aria-label="Layout" variant="outline" className="w-full" value={[layout]} onValueChange={([next]) => { if (next) setLayout(next as Layout); }}>
      {layouts.filter(([value]) => value !== "grid" || names.length > 2).map(([value, label]) => <ToggleGroupItem key={value} value={value} className="flex-1">{label}</ToggleGroupItem>)}
    </ToggleGroup>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Order">
      {names.map((name, index) => <Button key={index} size="sm" variant={picked === index ? "default" : "outline"} aria-pressed={picked === index} onClick={() => pick(index)}>{index + 1}. {name}</Button>)}
    </div>
    <p className="status-message empty:mt-0">Drag a person on the preview, or tap two names, to swap places.</p>
  </div>;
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

export type View = "solo" | "duo";

// Picks what the camera card shows. Both cameras' components stay mounted behind it.
export function ViewSwitch({ view, setView, dot }: { view: View; setView: (view: View) => void; dot: boolean }) {
  const item = "h-10 flex-1 rounded-md text-[0.83rem] text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm dark:aria-pressed:bg-input";
  return <ToggleGroup aria-label="Camera mode" spacing={1} className="mb-3 w-full bg-muted p-1" value={[view]} onValueChange={([next]) => { if (next) setView(next as View); }}>
    <ToggleGroupItem value="solo" className={item}><Camera aria-hidden /> Solo camera</ToggleGroupItem>
    <ToggleGroupItem value="duo" className={item}><Users aria-hidden /> Duo photo{dot && <span className="size-2 rounded-full bg-[#ff6b57]" aria-hidden />}</ToggleGroupItem>
  </ToggleGroup>;
}

// A relayed or forgotten camera must not run for hours, so it closes itself.
const duoSeconds = 10 * 60;

function useDuoLimit(live: boolean, setOpen: (open: boolean) => void) {
  const [left, setLeft] = useState(duoSeconds);
  const [expired, setExpired] = useState(false);
  const close = useRef(setOpen);
  useEffect(() => { close.current = setOpen; });
  useEffect(() => {
    if (!live) return;
    // Counted from a fixed end time, because background tabs slow their timers down.
    const end = Date.now() + duoSeconds * 1000;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds) return;
      setExpired(true);
      close.current(false);
    }, 1000);
    return () => { clearInterval(timer); setLeft(duoSeconds); };
  }, [live]);
  return { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`, expired };
}

type CardProps = {
  people: number;
  arrange?: ReactNode;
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

function DuoCard({ people, arrange, open, setOpen, opening, live, combined, aspect, countdown, shoot, message, voice, photo, children }: CardProps) {
  const url = useObjectUrl(photo);
  const limit = useDuoLimit(live, setOpen);
  return <>
    <div className="monitor-bezel !flex-none">
      <div className="monitor-bar" aria-hidden>
        <span className={cn("monitor-status", live && "live")}>{live ? `● LIVE ${limit.time}` : "○ STANDBY"}</span>
        <span>{people > 1 ? `${people} IN THE PICTURE` : `UP TO ${maxPeople} PEOPLE`}</span>
      </div>
      <div className={cn("relative grid max-h-[max(14rem,calc(100dvh-30rem))] w-full place-items-center overflow-hidden rounded-[3px] bg-[#222226]", !combined && "aspect-[16/10] max-[690px]:aspect-[4/3]")} style={combined ? { aspectRatio: aspect } : undefined}>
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
    <p className="status-message empty:mt-0 empty:min-h-0" role="status">{limit.expired && !open ? `The duo camera closed after ${duoSeconds / 60} minutes. Open it again to continue.` : message}</p>
    {arrange}
    {!open && <p className="status-message">Up to four people in one picture. Each shot fills the next slot of the strip. You can talk while your duo cameras are open.</p>}
    {open && !opening && !voice.available && <p className="status-message">No microphone. Your friend cannot hear you.</p>}
    {url && <div className="mt-3 flex items-center gap-3 rounded-lg border bg-background p-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- a blob made in the browser */}
      <img key={url} src={url} alt="Your duo photo" className="h-14 w-auto max-w-[35%] rounded object-contain shadow-sm animate-in fade-in zoom-in-95 duration-300" />
      <a className={cn(buttonVariants({ variant: "outline" }), "ml-auto min-w-0")} href={url} download="posestrip-duo.png"><Download data-icon="inline-start" aria-hidden /> Download duo photo</a>
    </div>}
  </>;
}

export function HostDuo({ session, frame, open, setOpen }: { session: HostSession; frame: Frame; open: boolean; setOpen: (open: boolean) => void }) {
  const { room, guests, cameras, shootRef, place } = session;
  const slot = frame.slots[0];
  const aspect = (slot.w * frame.canvas.width) / (slot.h * frame.canvas.height);
  const { stream, error } = useDuoCamera(open);
  const [countdown, setCountdown] = useState(0);
  const [photo, setPhoto] = useState<Blob>();
  const [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const ownVideo = useRef<HTMLVideoElement>(null);
  const [videos] = useState(() => new Map<string, HTMLVideoElement>());
  const combined = Boolean(stream && cameras.length);
  const [layout, setLayout] = useState<Layout>("grid");
  const [order, setOrder] = useState<string[]>(["host"]);
  // People keep the place they were given. Newcomers join at the end.
  const present = ["host", ...cameras];
  const people = [...order.filter((id) => present.includes(id)), ...present.filter((id) => !order.includes(id))];
  const lineup = people.join();
  const move = (a: number, b: number) => setOrder(swap(people, a, b));
  const grabbed = useRef<number>(undefined);

  function cellAt(event: PointerEvent<HTMLCanvasElement>) {
    const target = event.currentTarget;
    const box = target.getBoundingClientRect();
    // The canvas is drawn with object-contain, so it may have bars around it.
    const scale = Math.min(box.width / target.width, box.height / target.height);
    const x = (event.clientX - box.left - (box.width - target.width * scale) / 2) / scale;
    const y = (event.clientY - box.top - (box.height - target.height * scale) / 2) / scale;
    const found = cells(people.length, layout, target.width, target.height).findIndex((cell) => x >= cell.x && x < cell.x + cell.w && y >= cell.y && y < cell.y + cell.h);
    return found < 0 ? undefined : found;
  }
  const voice = useVoice(stream, (track) => room.current?.sendVoice(track));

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
      if (target) drawDuo(target, aspect, lineup.split(",").map((id) => id === "host" ? ownVideo.current : videos.get(id)), layout);
      next = requestAnimationFrame(tick);
    };
    next = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(next);
  }, [stream, lineup, layout, aspect, videos]);

  // Both screens follow this message, including a guest who has just joined.
  const connected = guests.map((guest) => guest.id).join();
  const inPicture = cameras.join();
  useEffect(() => {
    const ids = inPicture ? inPicture.split(",") : [];
    room.current?.broadcast((id) => ({ t: "duo-state", combined, countdown, aspect, people: ids.length + 1, full: ids.length === maxPeople - 1 && !ids.includes(id) }) satisfies DuoState);
  }, [room, combined, countdown, aspect, connected, inPicture]);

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
    || (!guests.length ? "Waiting for your friends to join."
      : !cameras.length ? "Waiting for your friends to open their duo cameras."
      : !stream ? "Your friends are ready. Open your duo camera." : "");

  const names = people.map((id) => id === "host" ? "You" : guests.find((guest) => guest.id === id)?.name ?? "Guest");

  return <DuoCard people={combined ? people.length : 1} arrange={combined && <Arrange names={names} layout={layout} setLayout={setLayout} move={move} />} open={open} setOpen={setOpen} opening={open && !stream && !error} live={Boolean(stream)} combined={combined} aspect={aspect} countdown={countdown} shoot={() => shootRef.current()} message={message} voice={voice} photo={photo}>
    {guests.map((guest) => <Feeder key={guest.id} id={guest.id} room={room} videos={videos} unlock={stream} />)}
    <Video stream={stream} videoRef={ownVideo} className="sr-only" />
    <canvas ref={canvas} onPointerDown={(event) => { grabbed.current = cellAt(event); event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerUp={(event) => {
        const from = grabbed.current;
        const to = cellAt(event);
        grabbed.current = undefined;
        if (from !== undefined && to !== undefined && from !== to) move(from, to);
      }}
      className={cn("absolute inset-0 size-full object-contain", !stream && "hidden", combined && "cursor-grab touch-none active:cursor-grabbing")} role="img" aria-label="Duo photo preview" />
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

  const message = error || (!stream ? "" : !state?.combined ? "Waiting for the host's duo camera. Until then you see only yourself." : state.full ? `The picture is full (${maxPeople} people). You can still watch and talk.` : "");

  return <DuoCard people={combined ? state?.people ?? 1 : 1} open={open} setOpen={setOpen} opening={open && !stream && !error} live={Boolean(stream)} combined={combined} aspect={state?.aspect ?? 4 / 3} countdown={state?.countdown ?? 0} shoot={() => room.current?.send({ t: "shoot" })} message={message} voice={voice} photo={photo}>
    <Voice stream={remote?.audio} unlock={stream} />
    {stream && <>
      <Video stream={remote?.video} className={cn("absolute inset-0 size-full object-contain", !combined && "hidden")} label="Duo photo preview" />
      {!combined && <Video stream={stream} className="absolute inset-0 size-full -scale-x-100 object-contain" label="Your duo camera" />}
    </>}
  </DuoCard>;
}
