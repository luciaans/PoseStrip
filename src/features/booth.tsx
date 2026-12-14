"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Camera, CameraOff, Download, ImagePlus, Maximize2, RotateCcw, Share2, SwitchCamera, Timer, X } from "lucide-react";
import { BoothSkeleton } from "@/components/booth-skeleton";
import { Pop, Reveal } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { campaignBySlug, eventBoothEnabled, type Campaign } from "@/core/campaigns";
import { boothFrames, framePhotoCount, slotPhotoIndex, type Frame } from "@/core/frames";
import { drawPhoto, loadFrameAssets, releaseCanvas, renderStrip, type Edit, type ExportType, type Filter, type Photo, type Story } from "@/core/photo";
import { defaultStory, StoryDesigner } from "./story-designer";
import { FramePicker } from "./frame-picker";
import { useDragZoom } from "./use-drag-zoom";
import { useFloating } from "./use-floating";
import checkIcon from "./check-icon.json";
import { HostDuo, ViewSwitch, type View } from "./duo-photo";
import { GuestBooth, SessionDialog, useHostSession } from "./shared-session";
import { useBooth, type EditChange } from "./use-booth";
import { useTelemetry } from "./use-telemetry";

// Seconds before the shutter fires. 0 takes the photo at once.
const timers = [3, 5, 10, 0];

const subscribeToHostname = () => () => {};
const browserHostname = () => window.location.hostname;
const serverHostname = () => "";

export function BoothRoute() {
  const params = useSearchParams();
  const slug = params.get("slug");
  const hostname = useSyncExternalStore(subscribeToHostname, browserHostname, serverHostname);
  const room = params.get("room");
  if (room !== null) return <GuestBooth code={room.toUpperCase()} />;
  if (slug !== null && !hostname) return <BoothSkeleton />;
  const campaign = slug && eventBoothEnabled(slug, hostname) ? campaignBySlug(slug) : undefined;
  if (slug !== null && !campaign) return <div className="content-page prose">
    <h1>Event booth unavailable</h1>
    <p>This event booth may have ended. You can still make a strip in the public booth.</p>
    <Link className={cn(buttonVariants())} href="/booth/">Open public booth</Link>
  </div>;
  return <BoothSelection key={`${slug ?? "public"}:${params.get("frame") ?? ""}`} requested={params.get("frame")} campaign={campaign} />;
}

function BoothSelection({ requested, campaign }: { requested: string | null; campaign?: Campaign }) {
  const available = campaign ? boothFrames.filter((frame) => campaign.frameIds.includes(frame.id)) : boothFrames;
  const [frame, setFrame] = useState(() => available.find((item) => item.id === requested) ?? available[0]);
  return <Booth frame={frame} available={available} selectFrame={setFrame} campaign={campaign} />;
}

function StripPreview({ frame, photos, disabled, onEdit, large = false }: { frame: Frame; photos: (Photo | null)[]; disabled: boolean; onEdit: (index: number) => void; large?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let active = true;
    let frameId = 0;
    void loadFrameAssets(frame)
      .catch(() => new Map<string, HTMLImageElement>())
      .then((assets) => {
        if (!active) return;
        frameId = requestAnimationFrame(() => {
          try {
            renderStrip(target, frame, photos, (large ? 2400 : 480) / Math.max(frame.canvas.width, frame.canvas.height), assets);
            setFailed(false);
          } catch {
            setFailed(true);
          }
        });
      });
    return () => { active = false; cancelAnimationFrame(frameId); releaseCanvas(target); };
  }, [frame, photos, large]);
  return <div className="preview-sheet" style={{ aspectRatio: frame.canvas.width / frame.canvas.height, width: large ? `calc(min(100vw - 32px, (100dvh - 120px) * ${frame.canvas.width / frame.canvas.height}) * var(--zoom, 1))` : Math.min(265, 310 * frame.canvas.width / frame.canvas.height) }}>
    <canvas ref={canvas} role="img" aria-label={`${frame.name} strip with ${photos.filter(Boolean).length} of ${photos.length} photos filled`} />
    {failed && <p role="status">Preview unavailable. You can still try exporting.</p>}
    {frame.slots.map((slot, index) => {
      const photoIndex = slotPhotoIndex(frame, index);
      return photos[photoIndex] && <button key={index} type="button" className="strip-slot" disabled={disabled}
        aria-label={`Edit photo ${photoIndex + 1}`} onClick={() => onEdit(photoIndex)}
        style={{ left: `${slot.x * 100}%`, top: `${slot.y * 100}%`, width: `${slot.w * 100}%`, height: `${slot.h * 100}%`, transform: slot.rotate ? `rotate(${slot.rotate}deg)` : undefined }} />;
    })}
  </div>;
}

// Zoom is a CSS variable set directly, so the scroll position can be corrected in the same event.
function StripViewer({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const zoom = useRef(1);
  const pointers = useRef(new Map<number, { x: number; y: number; moved: boolean }>());

  const zoomBy = useCallback((factor: number, clientX: number, clientY: number) => {
    const view = ref.current;
    if (!view) return;
    const next = Math.max(1, Math.min(4, zoom.current * factor));
    const ratio = next / zoom.current;
    const box = view.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    const left = (view.scrollLeft + x) * ratio - x;
    const top = (view.scrollTop + y) * ratio - y;
    zoom.current = next;
    view.style.setProperty("--zoom", String(next));
    view.scrollTo(left, top);
  }, []);

  useEffect(() => {
    const view = ref.current;
    if (!view) return;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * .0015), event.clientX, event.clientY);
    }
    view.addEventListener("wheel", wheel, { passive: false });
    return () => view.removeEventListener("wheel", wheel);
  }, [zoomBy]);

  function move(event: PointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    // Capture only once it is clearly a drag, so a plain tap still reaches the photo button.
    if (!previous.moved && Math.hypot(dx, dy) < 6) return;
    if (!previous.moved) event.currentTarget.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY, moved: true };
    pointers.current.set(event.pointerId, point);
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (!other) {
      event.currentTarget.scrollBy(-dx, -dy);
      return;
    }
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    if (before) zoomBy(Math.hypot(point.x - other.x, point.y - other.y) / before, (point.x + other.x) / 2, (point.y + other.y) / 2);
  }

  const release = (event: PointerEvent<HTMLDivElement>) => { pointers.current.delete(event.pointerId); };

  return <div ref={ref} className="strip-view" onPointerMove={move} onPointerUp={release} onPointerCancel={release}
    onPointerDown={(e) => { pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: false }); }}>{children}</div>;
}

function SlotThumbnail({ canvas }: { canvas: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    const ctx = target.getContext("2d");
    if (!ctx) return;
    const { width, height } = canvas;
    if (!width || !height) return;
    const side = Math.min(width, height);
    ctx.drawImage(canvas, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 48, 48);
  }, [canvas]);
  return <canvas ref={ref} width={48} height={48} aria-hidden />;
}

function EditPreview({ photo, aspect, update }: { photo: Photo; aspect: number; update: (change: EditChange) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const gestures = useDragZoom(ref, photo, update);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      const target = ref.current;
      if (!target) return;
      target.width = 480;
      target.height = Math.round(480 / aspect);
      const ctx = target.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, target.width, target.height);
      drawPhoto(ctx, photo, 0, 0, target.width, target.height);
    });
    return () => cancelAnimationFrame(frameId);
  }, [photo, aspect]);
  return <canvas ref={ref} className="edit-preview" role="img" aria-label="Edited photo preview. Drag to move, pinch or scroll to zoom."
    {...gestures} />;
}

function CheckIcon() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let active = true;
    let animation: { destroy: () => void } | undefined;
    // Loaded on demand so the player is not part of the first page load.
    void import("lottie-web/build/player/lottie_light").then(({ default: lottie }) => {
      if (!active || !ref.current) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const player = lottie.loadAnimation({ container: ref.current, renderer: "svg", loop: false, autoplay: !still, animationData: structuredClone(checkIcon) });
      if (still) player.goToAndStop(29, true);
      animation = player;
    }).catch(() => { /* The text still reports the result without the icon. */ });
    return () => { active = false; animation?.destroy(); };
  }, []);
  return <span ref={ref} className="check-icon" aria-hidden />;
}

function Range({ label, value, min, max, change }: { label: string; value: number; min: number; max: number; change: (value: number) => void }) {
  return <div className="range-label"><span aria-hidden>{label}</span>
    <Slider label={label} value={[value]} min={min} max={max} step={.05} onValueChange={(next) => change(Array.isArray(next) ? next[0] : next as number)} /></div>;
}

function Choice<T extends string>({ label, value, items, disabled, change }: { label: string; value: T; items: Record<T, string>; disabled?: boolean; change: (value: T) => void }) {
  const id = useId();
  return <div className="choice"><span id={id}>{label}</span>
    <Select items={items} value={value} disabled={disabled} modal={false} onValueChange={(next) => { if (next !== null) change(next); }}>
      <SelectTrigger aria-labelledby={id} className="min-w-28 pointer-coarse:data-[size=default]:h-11"><SelectValue /></SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end">
        {Object.entries<string>(items).map(([key, text]) => <SelectItem key={key} value={key as T} className="min-h-8 pointer-coarse:min-h-11">{text}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

function PhotoEditor({ edit, update }: { edit: Edit; update: (edit: Partial<Edit>) => void }) {
  return <div className="editor">
    <div className="editor-row">
      <Choice<Edit["fit"]> label="Crop" value={edit.fit} items={{ cover: "Fill slot", contain: "Fit photo" }} change={(fit) => update({ fit })} />
      <Choice<Filter> label="Filter" value={edit.filter} items={{ Original: "Original", Mono: "Mono", Sepia: "Sepia", "Warm Film": "Warm Film", "Cool Fade": "Cool Fade" }} change={(filter) => update({ filter })} />
    </div>
    <Range label="Zoom" value={edit.zoom} min={1} max={3} change={(zoom) => update({ zoom })} />
    <Range label="Move horizontally" value={edit.x} min={-1} max={1} change={(x) => update({ x })} />
    <Range label="Move vertically" value={edit.y} min={-1} max={1} change={(y) => update({ y })} />
    <label className="check-label"><Checkbox checked={edit.mirror} onCheckedChange={(mirror) => update({ mirror })} /> Mirror photo</label>
  </div>;
}

function Booth({ frame, available, selectFrame, campaign }: { frame: Frame; available: Frame[]; selectFrame: (value: Frame) => void; campaign?: Campaign }) {
  const telemetry = useTelemetry(campaign);
  const videoRef = useRef<HTMLVideoElement>(null);
  const booth = useBooth(frame, videoRef, telemetry.track);
  const picker = useRef<HTMLInputElement>(null);
  const shared = useHostSession(frame, booth.session.photos, booth.addPhoto);
  const completed = booth.session.photos.filter(Boolean).length;
  const photoCount = framePhotoCount(frame);
  const full = completed === photoCount;
  const selected = booth.session.photos[booth.session.active];
  const phase = booth.activity.phase;
  const cameraOpen = phase === "preview" || phase === "countdown";
  const busy = phase === "permission" || phase === "uploading" || phase === "exporting" || phase === "countdown";
  const [format, setFormat] = useState<ExportType>("image/png");
  const [timer, setTimer] = useState(timers[0]);
  const [smaller, setSmaller] = useState(false);
  const [vertical, setVertical] = useState(false);
  const [story, setStory] = useState(defaultStory);
  const [designing, setDesigning] = useState(false);

  function changeStory(update: (current: Story) => Story) {
    booth.discardOutput();
    setStory(update);
  }

  const [downloadedUrl, setDownloadedUrl] = useState<string>();
  const [flashing, setFlashing] = useState(false);
  const [editing, setEditing] = useState(false);
  const floating = useFloating();
  const [duoOpen, setDuoOpen] = useState(false);
  // A new session must not reopen the camera and microphone on its own.
  if (duoOpen && !shared.code) setDuoOpen(false);
  const [view, setView] = useState<View>("solo");
  const duoView = Boolean(shared.code) && view === "duo";
  const [fullscreen, setFullscreen] = useState(false);
  // Plain successes show as a short pill. Anything else, errors included, stays below the buttons.
  const added = /^(\d+ photos? added|Photo \d+ captured)\.$/.test(booth.message);

  useEffect(() => {
    if (!/^Photo \d+ captured\.$/.test(booth.message)) return;
    const start = requestAnimationFrame(() => setFlashing(true));
    const timer = setTimeout(() => setFlashing(false), 220);
    return () => { cancelAnimationFrame(start); clearTimeout(timer); };
  }, [booth.message]);

  // One camera user at a time: some phones mute the first stream when a second one starts.
  function openCamera() { setDuoOpen(false); setEditing(false); telemetry.start(); void booth.startCamera(); }

  function editPhoto(index: number) {
    if (cameraOpen) booth.stop();
    booth.select(index);
    setEditing(Boolean(booth.session.photos[index]));
  }

  async function share() {
    if (!booth.output) return;
    telemetry.track("share_requested");
    try { await navigator.share({ files: [booth.output.file] }); }
    catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) booth.setMessage("Sharing is unavailable. Use Download photo strip to save it.");
    }
  }

  const closeFullscreen = () => { setFullscreen(false); setEditing(false); };

  const editPanel = <Dialog open={Boolean(editing && selected && !cameraOpen && !busy)} onOpenChange={(open) => { if (!open) setEditing(false); }}>
    {selected && <DialogContent showCloseButton={false} style={floating.style}
      backdropProps={fullscreen ? { forceRender: true, className: "bg-transparent" } : undefined}
      className="top-auto left-auto block translate-x-0 translate-y-0 overflow-y-auto transition-none min-[691px]:right-[min(var(--right),calc(100vw-var(--width)))] min-[691px]:bottom-(--bottom) min-[691px]:max-h-[calc(100dvh-var(--bottom)-0.5rem)] min-[691px]:w-(--width) sm:max-w-[calc(100%-1rem)] max-[690px]:inset-x-0 max-[690px]:bottom-0 max-[690px]:max-h-[75dvh] max-[690px]:w-full max-[690px]:max-w-none max-[690px]:rounded-b-none">
      <button type="button" aria-label="Resize editor" tabIndex={-1} className="absolute top-0 left-0 size-5 cursor-nwse-resize touch-none rounded-tl-xl max-[690px]:hidden" data-resize {...floating.handlers}>
        <span className="absolute top-1.5 left-1.5 size-2 border-t-2 border-l-2 border-input" aria-hidden />
      </button>
      <div className="studio-title">
        <DialogTitle className="flex flex-1 items-center self-stretch select-none min-[691px]:touch-none min-[691px]:cursor-move" {...floating.handlers}>
          Edit photo {booth.session.active + 1}
        </DialogTitle>
        <DialogClose render={<Button variant="outline" size="icon" className="size-11" aria-label="Close editor" />}><X aria-hidden /></DialogClose>
      </div>
      <div className="editor-layout">
        {(() => {
          const activeSlot = frame.slots.find((_, index) => slotPhotoIndex(frame, index) === booth.session.active) ?? frame.slots[0];
          return <EditPreview photo={selected} aspect={(activeSlot.w * frame.canvas.width) / (activeSlot.h * frame.canvas.height)} update={booth.edit} />;
        })()}
        <PhotoEditor edit={selected.edit} update={booth.edit} />
      </div>
      <p className="status-message">Drag to move. Pinch or scroll on the photo to zoom.</p>
      <Button variant="destructive" className="mt-2 w-full" onClick={() => { setEditing(false); booth.remove(); }}>Remove photo</Button>
    </DialogContent>}
  </Dialog>;

  return <div style={campaign ? { "--campaign-color": campaign.brand.primaryColor } as CSSProperties : undefined}>
    <div className="booth-heading">
      <div>
        {campaign?.brand.logo && <Image src={campaign.brand.logo} alt="" width={64} height={64} />}
        <h1>{campaign?.brand.name ?? "Photo booth"}</h1>
        <p>{full ? "Review your photos and save your strip." : "Take photos or choose JPG and PNG files from your gallery."}</p>
      </div>
      <div className="flex flex-wrap gap-2">
      {shared.enabled && <SessionDialog session={shared} />}
      <Button variant="outline" onClick={() => { setEditing(false); booth.reset(); telemetry.reset(); setFormat("image/png"); setSmaller(false); setTimer(timers[0]); setVertical(false); setDesigning(false); if (story.image) releaseCanvas(story.image.canvas); setStory(defaultStory); }}><RotateCcw data-icon="inline-start" aria-hidden /> Start over</Button>
      </div>
    </div>

    {telemetry.enabled && <div className="consent-line"><label className="check-label">
      <Checkbox checked={telemetry.consent} onCheckedChange={telemetry.changeConsent} />
      Share optional event statistics
    </label><Link href="/privacy/">What is shared?</Link></div>}

    <div className="booth-grid">
      <section className="studio" aria-labelledby="capture-heading"><Reveal className="h-full"><Card className="h-full max-[690px]:[--card-spacing:--spacing(2.5)]"><CardContent className="studio-body">
        <div className="studio-title"><h2 id="capture-heading">Photos</h2><Badge variant="secondary" className="font-mono tabular-nums">{completed} / {photoCount}</Badge></div>
        {shared.code && <ViewSwitch view={view} setView={setView} dot={duoOpen || shared.cameras.length > 0} />}
        {/* Hidden, never unmounted: the solo video keeps its ref, and the duo keeps its cameras and connection. */}
        <div className={duoView ? "hidden" : "contents"}><div className="monitor-bezel">
          <div className="monitor-bar" aria-hidden>
            <span className={`monitor-status ${cameraOpen ? "live" : ""}`}>{cameraOpen ? "● LIVE" : "○ STANDBY"}</span>
            <span>SLOT {String(booth.session.active + 1).padStart(2, "0")} / {String(photoCount).padStart(2, "0")}</span>
            <span>{booth.facing === "user" ? "FRONT" : "REAR"}</span>
          </div>
          <div className="viewfinder">
            <video ref={videoRef} className={`${cameraOpen ? "active" : ""} ${booth.facing === "user" ? "mirrored" : ""}`}
              playsInline muted autoPlay aria-label="Live camera preview"
              aria-hidden={!cameraOpen} onLoadedData={() => booth.setReady(true)} />
            {(phase === "uploading" || phase === "permission") && <Skeleton className="screen-loading" aria-hidden />}
            <span className="thirds" aria-hidden />
            {cameraOpen && <span className="focus-box" aria-hidden />}
            <span className="reticle reticle-tl" aria-hidden />
            <span className="reticle reticle-tr" aria-hidden />
            <span className="reticle reticle-bl" aria-hidden />
            <span className="reticle reticle-br" aria-hidden />
            {flashing && <div className="shutter-flash" aria-hidden />}
            {!cameraOpen && <div className="viewfinder-empty"><Camera size={34} strokeWidth={1.35} aria-hidden />
              <span>{phase === "permission" ? "Waiting for camera permission…" : phase === "uploading" ? "Opening your photos…" : "Camera preview"}</span></div>}
            <div className="timer-picker">
              <Timer size={14} className="mr-1" aria-hidden />
              <ToggleGroup aria-label="Timer" spacing={0.5} value={[String(timer)]} disabled={phase === "countdown"} onValueChange={([next]) => { if (next !== undefined) setTimer(Number(next)); }}>
                {timers.map((seconds) => <ToggleGroupItem key={seconds} value={String(seconds)} size="sm" aria-label={seconds ? `Timer ${seconds} seconds` : "Timer off"}
                  className="h-7 min-w-9 rounded-full px-2 text-xs font-medium text-white/70 tabular-nums hover:bg-white/10 hover:text-white aria-pressed:bg-white aria-pressed:text-zinc-900">{seconds ? `${seconds}s` : "Off"}</ToggleGroupItem>)}
              </ToggleGroup>
            </div>
            {booth.activity.phase === "countdown" && <div className="countdown" role="status" aria-label={`${booth.activity.seconds} seconds to photo`}><Pop key={booth.activity.seconds} from={1.6}>{booth.activity.seconds}</Pop></div>}
          </div>
        </div></div>
        {shared.code && <div className={duoView ? "contents" : "hidden"}><HostDuo session={shared} frame={frame} open={duoOpen} setOpen={(next) => { if (next) booth.stop(); setDuoOpen(next); }} /></div>}
        <div className="slot-list" aria-label="Photo slots">{booth.session.photos.map((photo, index) => <Button
          variant="outline" size="icon" key={index} disabled={busy}
          className={`size-13 overflow-hidden p-0 max-[690px]:size-11 [&_canvas]:size-full font-mono text-muted-foreground aria-pressed:ring-2 aria-pressed:ring-ring aria-pressed:ring-offset-2 aria-pressed:ring-offset-card ${phase === "uploading" && !photo ? "animate-pulse" : ""}`}
          aria-label={`Photo ${index + 1}, ${photo ? "filled" : "empty"}`} aria-pressed={booth.session.active === index}
          onClick={() => cameraOpen ? booth.select(index) : editPhoto(index)}>{photo ? <Pop className="size-full"><SlotThumbnail canvas={photo.canvas} /></Pop> : <span>{index + 1}</span>}</Button>)}</div>
        <input type="file" ref={picker} hidden accept="image/jpeg,image/png,.jpg,.jpeg,.png" multiple
          onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; if (files.length) { setEditing(false); telemetry.start(); void booth.upload(files); } }} />
        <div className={duoView ? "hidden" : "contents"}><div className="booth-actions">
          {phase === "countdown" ? <Button onClick={booth.cancelCountdown}>Cancel countdown</Button> :
            cameraOpen ? <Button disabled={!booth.ready} onClick={() => booth.capture(timer)}><Camera data-icon="inline-start" aria-hidden /> {selected ? "Retake photo" : "Take photo"}</Button> :
            <Button disabled={busy} onClick={openCamera}><Camera data-icon="inline-start" aria-hidden /> Open camera</Button>}
          <Button variant="outline" disabled={phase === "uploading" || phase === "exporting"} onClick={() => picker.current?.click()}>
            <ImagePlus data-icon="inline-start" aria-hidden /> {full ? "Replace photo" : "Upload photos"}
          </Button>
          {cameraOpen && <Button variant="outline" size="icon" data-icon-only aria-label="Switch camera" title="Switch camera"
            onClick={() => void booth.startCamera(booth.facing === "user" ? "environment" : "user")}><SwitchCamera aria-hidden /></Button>}
          {(cameraOpen || phase === "permission" || phase === "uploading") && <Button variant="ghost" onClick={booth.stop}>
            <CameraOff data-icon="inline-start" aria-hidden /> {phase === "uploading" ? "Cancel upload" : "Close camera"}
          </Button>}
        </div>
        <p className="status-message" role="status">{added ? "" : booth.message}</p></div>
      </CardContent></Card></Reveal></section>

      <section className="print-panel" aria-labelledby="print-heading"><Reveal delay={.1}><Card><CardContent>
        <div className="studio-title"><h2 id="print-heading">Your strip</h2></div>
        <FramePicker frame={frame} available={available} disabled={busy}
          onChange={(next) => { setEditing(false); booth.fitFrame(framePhotoCount(next)); selectFrame(next); }} />
        <div className="strip-stage"><Reveal key={frame.id}><StripPreview frame={frame} photos={booth.session.photos} disabled={busy} onEdit={editPhoto} /></Reveal>
          <Button variant="outline" size="icon" className="absolute right-2.5 bottom-2.5 size-8 rounded-md bg-background/75 shadow-xs backdrop-blur-sm hover:bg-background/95" title="Zoom" aria-label="Zoom: view strip full screen" onClick={() => setFullscreen(true)}><Maximize2 className="size-3.5!" aria-hidden /></Button>
        </div>
        {completed > 0 && <p className="status-message">Tap a photo to edit it.</p>}
        {booth.hidden > 0 && <p className="status-message">{booth.hidden} more {booth.hidden === 1 ? "photo is" : "photos are"} kept. Pick a frame with more slots to see {booth.hidden === 1 ? "it" : "them"}.</p>}
        <div className="output-settings">
          <Choice label="Size" value={vertical ? "story" : "strip"} items={{ strip: "Strip only", story: "IG Story 9:16" }} disabled={phase === "exporting"} change={(size) => {
            booth.discardOutput();
            setVertical(size === "story");
            setDesigning(size === "story");
          }} />
          <Choice<ExportType> label="Format" value={format} items={{ "image/png": "PNG", "image/jpeg": "JPEG" }} disabled={phase === "exporting"} change={(next) => {
            booth.discardOutput();
            setFormat(next);
          }} />
          {vertical && <Button variant="outline" disabled={phase === "exporting"} onClick={() => setDesigning(true)}>Edit Story design</Button>}
          <label className="check-label"><Checkbox checked={smaller} disabled={phase === "exporting"} onCheckedChange={(checked) => {
            booth.discardOutput();
            setSmaller(checked);
          }} /> Smaller file</label>
        </div>
        <Button size="lg" className="w-full" disabled={!full || busy} onClick={() => void booth.compose(format, smaller, vertical ? story : undefined)}>
          {phase === "exporting" ? "Creating your strip…" : "Create photo strip"}
        </Button>
        {booth.output && <>
          <Reveal className="save-actions flex-col">
            {booth.output.shareAvailable && <Button size="lg" onClick={() => void share()}><Share2 data-icon="inline-start" aria-hidden /> Share to Instagram &amp; more</Button>}
            <a className={cn(buttonVariants({ variant: "outline", size: "lg" }))} href={booth.output.url} download={booth.output.file.name}
              onClick={() => { telemetry.track("download_requested"); setDownloadedUrl(booth.output?.url); }}><Download data-icon="inline-start" aria-hidden /> Download photo strip</a>
          </Reveal>
          {!booth.output.shareAvailable && <p className="save-note">To post on Instagram, download the strip and upload it from the app. On most phones you can share it directly from here.</p>}
          {downloadedUrl === booth.output.url && <p className="save-note" role="status">If your browser opens the image, use its menu to save it.</p>}
          {campaign?.cta && <a className={cn(buttonVariants({ variant: "link" }))} href={campaign.cta.url} target="_blank" rel="noopener noreferrer" onClick={() => telemetry.track("cta_clicked")}>{campaign.cta.label}</a>}
        </>}
      </CardContent></Card></Reveal></section>
    </div>

    <div role="status">{added && <span className="toast" key={booth.message}><CheckIcon />{booth.message}</span>}</div>

    {vertical && designing && <StoryDesigner frame={frame} photos={booth.session.photos} story={story} change={changeStory} close={() => setDesigning(false)} />}

    <Dialog open={fullscreen} onOpenChange={(open) => { if (!open) closeFullscreen(); }} disablePointerDismissal>
      <DialogContent showCloseButton={false} className="strip-full top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-black/85 px-0 pt-15 pb-2 text-zinc-100 ring-0 sm:max-w-none">
        <DialogTitle className="sr-only">Full screen strip</DialogTitle>
        <DialogClose render={<Button variant="secondary" size="icon" className="absolute top-3 right-3" aria-label="Exit full screen" />}><X aria-hidden /></DialogClose>
        <StripViewer><StripPreview large frame={frame} photos={booth.session.photos} disabled={busy} onEdit={editPhoto} /></StripViewer>
        <p className="strip-full-hint">Scroll or pinch to zoom. Drag to move.</p>
        {fullscreen && editPanel}
      </DialogContent>
    </Dialog>
    {!fullscreen && editPanel}
  </div>;
}
