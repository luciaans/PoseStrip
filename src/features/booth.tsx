"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Camera, CameraOff, ChevronDown, Download, ImagePlus, Maximize2, RotateCcw, Share2, SwitchCamera, X } from "lucide-react";
import { campaignBySlug, eventBoothEnabled, type Campaign } from "@/core/campaigns";
import { frameById, frames, type Frame } from "@/core/frames";
import { drawPhoto, loadFrameAssets, photoPlacement, releaseCanvas, renderStrip, type Edit, type ExportType, type Filter, type Photo } from "@/core/photo";
import checkIcon from "./check-icon.json";
import { useBooth, type EditChange } from "./use-booth";
import { useTelemetry } from "./use-telemetry";

const subscribeToHostname = () => () => {};
const browserHostname = () => window.location.hostname;
const serverHostname = () => "";

export function BoothRoute() {
  const params = useSearchParams();
  const slug = params.get("slug");
  const hostname = useSyncExternalStore(subscribeToHostname, browserHostname, serverHostname);
  if (slug !== null && !hostname) return <p role="status">Opening the event booth…</p>;
  const campaign = slug && eventBoothEnabled(slug, hostname) ? campaignBySlug(slug) : undefined;
  if (slug !== null && !campaign) return <div className="content-page prose">
    <h1>Event booth unavailable</h1>
    <p>This event booth may have ended. You can still make a strip in the public booth.</p>
    <Link className="button primary" href="/booth/">Open public booth</Link>
  </div>;
  return <BoothSelection key={`${slug ?? "public"}:${params.get("frame") ?? ""}`} requested={params.get("frame")} campaign={campaign} />;
}

function BoothSelection({ requested, campaign }: { requested: string | null; campaign?: Campaign }) {
  const available = campaign ? frames.filter((frame) => campaign.frameIds.includes(frame.id)) : frames;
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
    {frame.slots.map((slot, index) => photos[index] && <button key={index} type="button" className="strip-slot" disabled={disabled}
      aria-label={`Edit photo ${index + 1}`} onClick={() => onEdit(index)}
      style={{ left: `${slot.x * 100}%`, top: `${slot.y * 100}%`, width: `${slot.w * 100}%`, height: `${slot.h * 100}%` }} />)}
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

// A modal dialog makes everything behind it inert, and the browser handles Escape.
const openModal = (dialog: HTMLDialogElement | null) => { if (dialog && !dialog.open) dialog.showModal(); };

function EditPreview({ photo, aspect, update }: { photo: Photo; aspect: number; update: (change: EditChange) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const clampZoom = (zoom: number) => Math.max(1, Math.min(3, zoom));
  const release = (event: PointerEvent<HTMLCanvasElement>) => { pointers.current.delete(event.pointerId); };

  // React registers wheel listeners as passive, which cannot stop the page from scrolling.
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      update((edit) => ({ zoom: clampZoom(edit.zoom * Math.exp(-event.deltaY * .0015)) }));
    }
    target.addEventListener("wheel", wheel, { passive: false });
    return () => target.removeEventListener("wheel", wheel);
  }, [update]);

  function drag(event: PointerEvent<HTMLCanvasElement>) {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      if (before) update((edit) => ({ zoom: clampZoom(edit.zoom * Math.hypot(point.x - other.x, point.y - other.y) / before) }));
      return;
    }
    const target = event.currentTarget;
    const box = target.getBoundingClientRect();
    // object-fit: contain can letterbox the canvas, so the larger ratio is the real scale.
    const scale = Math.max(target.width / box.width, target.height / box.height);
    const dx = (point.x - previous.x) * scale;
    const dy = (point.y - previous.y) * scale;
    const move = (value: number, delta: number, slack: number) => slack < 1 ? value : Math.max(-1, Math.min(1, value + delta / (slack / 2)));
    const { width, height } = target;
    update((edit) => {
      const { w, h } = photoPlacement(photo.canvas.width, photo.canvas.height, width, height, edit);
      return { x: move(edit.x, edit.mirror ? -dx : dx, Math.abs(width - w)), y: move(edit.y, dy, Math.abs(height - h)) };
    });
  }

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
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
    onPointerMove={drag} onPointerUp={release} onPointerCancel={release} />;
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

function PhotoEditor({ edit, update }: { edit: Edit; update: (edit: Partial<Edit>) => void }) {
  return <div className="editor">
    <div className="editor-row">
      <label>Crop <select value={edit.fit} onChange={(e) => update({ fit: e.target.value as Edit["fit"] })}><option value="cover">Fill slot</option><option value="contain">Fit photo</option></select></label>
      <label>Filter <select value={edit.filter} onChange={(e) => update({ filter: e.target.value as Filter })}>
        <option>Original</option>
        <option>Mono</option>
        <option>Sepia</option>
        <option>Warm Film</option>
        <option>Cool Fade</option>
      </select></label>
    </div>
    <label className="range-label">Zoom <input type="range" min="1" max="3" step=".05" value={edit.zoom} onChange={(e) => update({ zoom: Number(e.target.value) })} /></label>
    <label className="range-label">Move horizontally <input type="range" min="-1" max="1" step=".05" value={edit.x} onChange={(e) => update({ x: Number(e.target.value) })} /></label>
    <label className="range-label">Move vertically <input type="range" min="-1" max="1" step=".05" value={edit.y} onChange={(e) => update({ y: Number(e.target.value) })} /></label>
    <label className="check-label"><input type="checkbox" checked={edit.mirror} onChange={(e) => update({ mirror: e.target.checked })} /> Mirror photo</label>
  </div>;
}

function Booth({ frame, available, selectFrame, campaign }: { frame: Frame; available: Frame[]; selectFrame: (value: Frame) => void; campaign?: Campaign }) {
  const telemetry = useTelemetry(campaign);
  const videoRef = useRef<HTMLVideoElement>(null);
  const booth = useBooth(frame, videoRef, telemetry.track);
  const picker = useRef<HTMLInputElement>(null);
  const completed = booth.session.photos.filter(Boolean).length;
  const full = completed === frame.slots.length;
  const selected = booth.session.photos[booth.session.active];
  const phase = booth.activity.phase;
  const cameraOpen = phase === "preview" || phase === "countdown";
  const busy = phase === "permission" || phase === "uploading" || phase === "exporting" || phase === "countdown";
  const [format, setFormat] = useState<ExportType>("image/png");
  const [smaller, setSmaller] = useState(false);
  const [downloadedUrl, setDownloadedUrl] = useState<string>();
  const [flashing, setFlashing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  // Plain successes show as a short pill. Anything else, errors included, stays below the buttons.
  const added = /^(\d+ photos? added|Photo \d+ captured)\.$/.test(booth.message);

  useEffect(() => {
    if (!/^Photo \d+ captured\.$/.test(booth.message)) return;
    const start = requestAnimationFrame(() => setFlashing(true));
    const timer = setTimeout(() => setFlashing(false), 220);
    return () => { cancelAnimationFrame(start); clearTimeout(timer); };
  }, [booth.message]);

  function openCamera() { setEditing(false); telemetry.start(); void booth.startCamera(); }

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

  const editPanel = editing && selected && !cameraOpen && !busy && <dialog className="edit-float" aria-labelledby="edit-heading" ref={openModal}
    onClose={(e) => { e.stopPropagation(); setEditing(false); }}>
    <div className="studio-title">
      <h3 id="edit-heading">Edit photo {booth.session.active + 1}</h3>
      <button type="button" className="button secondary icon-button" aria-label="Close editor" autoFocus onClick={() => setEditing(false)}><X size={18} aria-hidden /></button>
    </div>
    <div className="editor-layout">
      <EditPreview photo={selected} aspect={(frame.slots[booth.session.active].w * frame.canvas.width) / (frame.slots[booth.session.active].h * frame.canvas.height)} update={booth.edit} />
      <PhotoEditor edit={selected.edit} update={booth.edit} />
    </div>
    <p className="status-message">Drag to move. Pinch or scroll on the photo to zoom.</p>
    <button type="button" className="button secondary remove-photo" onClick={() => { setEditing(false); booth.remove(); }}>Remove photo</button>
  </dialog>;

  return <div style={campaign ? { "--campaign-color": campaign.brand.primaryColor } as CSSProperties : undefined}>
    <div className="booth-heading">
      <div>
        {campaign?.brand.logo && <Image src={campaign.brand.logo} alt="" width={64} height={64} />}
        <h1>{campaign?.brand.name ?? "Photo booth"}</h1>
        <p>{full ? "Review your photos and save your strip." : "Take photos or choose JPG and PNG files from your gallery."}</p>
      </div>
      <button className="button secondary" type="button" onClick={() => { setEditing(false); booth.reset(); telemetry.reset(); setFormat("image/png"); setSmaller(false); }}><RotateCcw size={16} aria-hidden /> Start over</button>
    </div>

    {telemetry.enabled && <div className="consent-line"><label className="check-label">
      <input type="checkbox" checked={telemetry.consent} onChange={(e) => telemetry.changeConsent(e.target.checked)} />
      Share optional event statistics
    </label><Link href="/privacy/">What is shared?</Link></div>}

    <div className="booth-grid">
      <section className="studio" aria-labelledby="capture-heading">
        <div className="studio-title"><h2 id="capture-heading">Photos</h2><span>{completed} / {frame.slots.length}</span></div>
        <div className="monitor-bezel">
          <div className="monitor-bar" aria-hidden>
            <span className={`monitor-status ${cameraOpen ? "live" : ""}`}>{cameraOpen ? "● LIVE" : "○ STANDBY"}</span>
            <span>SLOT {String(booth.session.active + 1).padStart(2, "0")} / {String(frame.slots.length).padStart(2, "0")}</span>
            <span>{booth.facing === "user" ? "FRONT" : "REAR"}</span>
          </div>
          <div className="viewfinder">
            <video ref={videoRef} className={`${cameraOpen ? "active" : ""} ${booth.facing === "user" ? "mirrored" : ""}`}
              playsInline muted autoPlay aria-label="Live camera preview"
              aria-hidden={!cameraOpen} onLoadedData={() => booth.setReady(true)} />
            <span className="reticle reticle-tl" aria-hidden />
            <span className="reticle reticle-tr" aria-hidden />
            <span className="reticle reticle-bl" aria-hidden />
            <span className="reticle reticle-br" aria-hidden />
            {flashing && <div className="shutter-flash" aria-hidden />}
            {!cameraOpen && <div className="viewfinder-empty"><Camera size={34} strokeWidth={1.35} aria-hidden />
              <span>{phase === "permission" ? "Waiting for camera permission…" : phase === "uploading" ? "Opening your photos…" : "Camera preview"}</span></div>}
            {booth.activity.phase === "countdown" && <div className="countdown" role="status" aria-label={`${booth.activity.seconds} seconds to photo`}>{booth.activity.seconds}</div>}
          </div>
        </div>
        <div className="slot-list" aria-label="Photo slots">{booth.session.photos.map((photo, index) => <button
          className="slot-button" type="button" key={index} disabled={busy}
          aria-label={`Photo ${index + 1}, ${photo ? "filled" : "empty"}`} aria-pressed={booth.session.active === index}
          onClick={() => cameraOpen ? booth.select(index) : editPhoto(index)}>{photo ? <SlotThumbnail canvas={photo.canvas} /> : <span>{index + 1}</span>}</button>)}
          <span role="status">{added && <span className="added-pill" key={booth.message}><CheckIcon />{booth.message}</span>}</span></div>
        <input type="file" ref={picker} hidden accept="image/jpeg,image/png,.jpg,.jpeg,.png" multiple
          onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; if (files.length) { setEditing(false); telemetry.start(); void booth.upload(files); } }} />
        <div className="booth-actions">
          {phase === "countdown" ? <button type="button" className="button primary" onClick={booth.cancelCountdown}>Cancel countdown</button> :
            cameraOpen ? <button type="button" className="button primary" disabled={!booth.ready} onClick={booth.capture}><Camera size={18} aria-hidden /> {selected ? "Retake photo" : "Take photo"}</button> :
            <button type="button" className="button primary" disabled={busy} onClick={openCamera}><Camera size={18} aria-hidden /> Open camera</button>}
          <button className="button secondary" type="button" disabled={phase === "uploading" || phase === "exporting"} onClick={() => picker.current?.click()}>
            <ImagePlus size={18} aria-hidden /> {full ? "Replace photo" : "Upload photos"}
          </button>
          {cameraOpen && <button className="button secondary icon-button" type="button" aria-label="Switch camera" title="Switch camera"
            onClick={() => void booth.startCamera(booth.facing === "user" ? "environment" : "user")}><SwitchCamera size={19} aria-hidden /></button>}
          {(cameraOpen || phase === "permission" || phase === "uploading") && <button className="button quiet" type="button" onClick={booth.stop}>
            <CameraOff size={17} aria-hidden /> {phase === "uploading" ? "Cancel upload" : "Close camera"}
          </button>}
        </div>
        <p className="status-message" role="status">{added ? "" : booth.message}</p>
      </section>

      <section className="print-panel" aria-labelledby="print-heading">
        <div className="studio-title"><h2 id="print-heading">Your strip</h2></div>
        <label className="frame-select">Frame <span className="select-shell"><select value={frame.id} disabled={busy}
          onChange={(e) => { const next = frameById(e.target.value); if (next) { setEditing(false); booth.fitFrame(next.slots.length); selectFrame(next); } }}>
          {available.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.layout}</option>)}</select><ChevronDown size={16} aria-hidden /></span></label>
        <div className="strip-stage"><StripPreview frame={frame} photos={booth.session.photos} disabled={busy} onEdit={editPhoto} />
          <button type="button" className="button secondary strip-zoom" aria-label="Zoom: view strip full screen" onClick={() => setFullscreen(true)}><Maximize2 size={14} aria-hidden /> Zoom</button>
        </div>
        {completed > 0 && <p className="status-message">Tap a photo to edit it.</p>}
        {booth.hidden > 0 && <p className="status-message">{booth.hidden} more {booth.hidden === 1 ? "photo is" : "photos are"} kept. Pick a frame with more slots to see {booth.hidden === 1 ? "it" : "them"}.</p>}
        <div className="output-settings">
          <label>Format <select value={format} disabled={phase === "exporting"} onChange={(e) => {
            booth.discardOutput();
            setFormat(e.target.value as ExportType);
          }}>
            <option value="image/png">PNG</option><option value="image/jpeg">JPEG</option></select></label>
          <label className="check-label"><input type="checkbox" checked={smaller} disabled={phase === "exporting"} onChange={(e) => {
            booth.discardOutput();
            setSmaller(e.target.checked);
          }} /> Smaller file</label>
        </div>
        <button className="button primary print-action" type="button" disabled={!full || busy} onClick={() => void booth.compose(format, smaller)}>
          {phase === "exporting" ? "Creating your strip…" : "Create photo strip"}
        </button>
        {booth.output && <>
          <div className="save-actions">
            {booth.output.shareAvailable && <button className="button primary share-action" type="button" onClick={() => void share()}><Share2 size={17} aria-hidden /> Share to Instagram &amp; more</button>}
            <a className="button secondary" href={booth.output.url} download={booth.output.file.name}
              onClick={() => { telemetry.track("download_requested"); setDownloadedUrl(booth.output?.url); }}><Download size={18} aria-hidden /> Download photo strip</a>
          </div>
          {!booth.output.shareAvailable && <p className="save-note">To post on Instagram, download the strip and upload it from the app. On most phones you can share it directly from here.</p>}
          {downloadedUrl === booth.output.url && <p className="save-note" role="status">If your browser opens the image, use its menu to save it.</p>}
          {campaign?.cta && <a className="text-link campaign-cta" href={campaign.cta.url} target="_blank" rel="noopener noreferrer" onClick={() => telemetry.track("cta_clicked")}>{campaign.cta.label}</a>}
        </>}
      </section>
    </div>

    {fullscreen ? <dialog className="strip-full" aria-label="Full screen strip" ref={openModal}
      onClose={() => { setFullscreen(false); setEditing(false); }}>
      <button type="button" className="button secondary icon-button strip-full-close" aria-label="Exit full screen" onClick={() => { setFullscreen(false); setEditing(false); }}><X size={20} aria-hidden /></button>
      <StripViewer><StripPreview large frame={frame} photos={booth.session.photos} disabled={busy} onEdit={editPhoto} /></StripViewer>
      <p className="strip-full-hint">Scroll or pinch to zoom. Drag to move.</p>
      {editPanel}
    </dialog> : editPanel}
  </div>;
}
