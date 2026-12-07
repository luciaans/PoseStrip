"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ImagePlus, X } from "lucide-react";
import { HexColorInput, HexColorPicker } from "react-colorful";
import type { Frame } from "@/core/frames";
import { decodePhoto, defaultEdit, loadFrameAssets, renderStory, type Backdrop, type Photo, type Story } from "@/core/photo";
import type { EditChange } from "./use-booth";
import { openModal, useDragZoom } from "./use-drag-zoom";

export const defaultStory: Story = { backdrop: "match", color: "#e84225" };
const swatches = ["#e84225", "#f4aab6", "#f4dc88", "#cbdca5", "#3563a2", "#ffffff", "#111113"];

const backdrops: { value: Backdrop; label: string }[] = [
  { value: "match", label: "Match frame" },
  { value: "blur", label: "Blurred photo" },
  { value: "confetti", label: "Confetti" },
  { value: "stripes", label: "Stripes" },
  { value: "checker", label: "Checker" },
  { value: "custom", label: "Custom" },
];

// Draws the Story into a canvas, again whenever the inputs change.
function useStoryCanvas(ref: RefObject<HTMLCanvasElement | null>, frame: Frame, photos: (Photo | null)[], story: Story, scale: number) {
  useEffect(() => {
    let active = true;
    void loadFrameAssets(frame)
      .catch(() => new Map<string, HTMLImageElement>())
      .then((assets) => { if (active && ref.current) renderStory(ref.current, frame, photos, scale, story, assets); });
    return () => { active = false; };
  }, [ref, frame, photos, story, scale]);
}

function BackdropThumbnail({ frame, photos, story, value }: { frame: Frame; photos: (Photo | null)[]; story: Story; value: Backdrop }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const shown = useMemo(() => ({ ...story, backdrop: value }), [story, value]);
  useStoryCanvas(ref, frame, photos, shown, .15);
  return <canvas ref={ref} aria-hidden />;
}

type Props = { frame: Frame; photos: (Photo | null)[]; story: Story; change: (update: (story: Story) => Story) => void; close: () => void };

export function StoryDesigner({ frame, photos, story, change, close }: Props) {
  const preview = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [second, setSecond] = useState(false);
  const gradient = Boolean(story.color2);
  const color = second && story.color2 ? story.color2 : story.color;
  const setColor = (value: string) => change((current) => second && current.color2 ? { ...current, color2: value } : { ...current, color: value });
  const setGradient = (on: boolean) => { setSecond(false); change((current) => ({ ...current, color2: on ? current.color2 ?? "#3563a2" : undefined })); };
  const image = story.backdrop === "custom" ? story.image : undefined;

  const editImage = (next: EditChange) => change((current) => current.image
    ? { ...current, image: { ...current.image, edit: { ...current.image.edit, ...(typeof next === "function" ? next(current.image.edit) : next) } } }
    : current);
  const gestures = useDragZoom(preview, image, editImage);

  useStoryCanvas(preview, frame, photos, story, .4);

  async function upload(file: File) {
    try {
      const photo = await decodePhoto(file);
      setError("");
      change((current) => ({ ...current, image: { ...photo, edit: defaultEdit } }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That image could not be opened.");
    }
  }

  return <dialog className="story-dialog" aria-labelledby="story-heading" ref={openModal} onClose={close}>
    <div className="studio-title">
      <h3 id="story-heading">IG Story design</h3>
      <button type="button" className="button secondary icon-button" aria-label="Close Story design" onClick={close}><X size={18} aria-hidden /></button>
    </div>
    <div className="story-layout">
      <canvas ref={preview} className={`story-preview ${image ? "movable" : ""}`} role="img" aria-label="Instagram Story preview" {...gestures} />
      <div className="story-controls">
        <div className={`backdrop-options ${story.backdrop === "custom" ? "compact" : ""}`} role="group" aria-label="Background">
          {backdrops.map(({ value, label }) => <button key={value} type="button" aria-pressed={story.backdrop === value} onClick={() => change((current) => ({ ...current, backdrop: value }))}>
            <BackdropThumbnail frame={frame} photos={photos} story={story} value={value} />{label}</button>)}
        </div>
        {story.backdrop === "custom" && <>
          <input type="file" ref={picker} hidden aria-label="Background image file" accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />
          <button type="button" className="button secondary" onClick={() => picker.current?.click()}><ImagePlus size={16} aria-hidden /> {image ? "Change image" : "Use my image"}</button>
          {image && <>
            <label>Zoom <input type="range" min="1" max="3" step=".05" value={image.edit.zoom} onChange={(e) => editImage({ zoom: Number(e.target.value) })} /></label>
            <label className="check-label"><input type="checkbox" checked={image.edit.fit === "contain"} onChange={(e) => editImage({ fit: e.target.checked ? "contain" : "cover", zoom: 1, x: 0, y: 0 })} /> Show whole image</label>
            <p className="status-message">Drag the preview to move the image. Pinch or scroll to zoom.</p>
            <button type="button" className="button quiet" onClick={() => change((current) => ({ ...current, image: undefined }))}>Remove image</button>
          </>}
          {/* The color is only visible without an image, or around a whole image. */}
          {(!image || image.edit.fit === "contain") && <div className="color-picker">
            <div className="segmented" role="group" aria-label="Fill">
              <button type="button" aria-pressed={!gradient} onClick={() => setGradient(false)}>Solid</button>
              <button type="button" aria-pressed={gradient} onClick={() => setGradient(true)}>Gradient</button>
            </div>
            {gradient && <div className="segmented" role="group" aria-label="Gradient color to edit">
              {[story.color, story.color2].map((value, index) => <button key={index} type="button" aria-pressed={second === Boolean(index)} onClick={() => setSecond(Boolean(index))}>
                <span className="chip" style={{ background: value }} aria-hidden /> Color {index + 1}</button>)}
            </div>}
            <HexColorPicker color={color} onChange={setColor} />
            <div className="swatches">{swatches.map((value) => <button key={value} type="button" style={{ background: value }} aria-label={`Use color ${value}`}
              aria-pressed={color === value} onClick={() => setColor(value)} />)}</div>
            <HexColorInput className="hex-input" aria-label="Hex color" prefixed color={color} onChange={setColor} />
          </div>}
        </>}
        {error && <p className="status-message" role="alert">{error}</p>}
        <button type="button" className="button primary story-done" onClick={close}>Done</button>
      </div>
    </div>
  </dialog>;
}
