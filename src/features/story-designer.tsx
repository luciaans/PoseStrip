"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ImagePlus, X } from "lucide-react";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Frame } from "@/core/frames";
import { decodePhoto, defaultEdit, loadFrameAssets, renderStory, releaseCanvas, type Backdrop, type Photo, type Story } from "@/core/photo";
import type { EditChange } from "./use-booth";
import { useDragZoom } from "./use-drag-zoom";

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
      .then((assets) => { if (active && ref.current) renderStory(ref.current, frame, photos, scale, story, assets); })
      .catch(() => { /* Export reports unavailable artwork when the user creates the strip. */ });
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

export function StoryDesigner(props: Props) {
  return <Dialog open onOpenChange={(open) => { if (!open) props.close(); }} disablePointerDismissal>
    <DialogContent showCloseButton={false} className="block max-h-[calc(100dvh-1.5rem)] w-155 max-w-[calc(100%-1.5rem)] overflow-y-auto sm:max-w-155">
      <StoryBody {...props} />
    </DialogContent>
  </Dialog>;
}

// Separate component, so the canvas exists by the time its effects run.
function StoryBody({ frame, photos, story, change, close }: Props) {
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
      if (story.image) releaseCanvas(story.image.canvas);
      change((current) => ({ ...current, image: { ...photo, edit: defaultEdit } }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That image could not be opened.");
    }
  }

  const pressed = "border-input aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground";

  return <>
    <div className="studio-title">
      <DialogTitle>IG Story design</DialogTitle>
      <DialogClose render={<Button variant="outline" size="icon-sm" aria-label="Close Story design" />}><X aria-hidden /></DialogClose>
    </div>
    <div className="story-layout">
      <canvas ref={preview} className={`story-preview ${image ? "movable" : ""}`} role="img" aria-label="Instagram Story preview" {...gestures} />
      <div className="story-controls">
        <ToggleGroup className={`backdrop-options grid w-full grid-cols-3 gap-2 ${story.backdrop === "custom" ? "compact" : ""}`} aria-label="Background" value={[story.backdrop]}
          onValueChange={([value]) => { if (value) change((current) => ({ ...current, backdrop: value as Backdrop })); }}>
          {backdrops.map(({ value, label }) => <ToggleGroupItem key={value} value={value} variant="outline"
            className="h-auto min-h-9 flex-col gap-1.5 p-1.5 text-xs aria-pressed:border-ring aria-pressed:bg-(--link-soft)">
            <BackdropThumbnail frame={frame} photos={photos} story={story} value={value} />{label}</ToggleGroupItem>)}
        </ToggleGroup>
        {story.backdrop === "custom" && <>
          <input type="file" ref={picker} hidden aria-label="Background image file" accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />
          <Button variant="outline" onClick={() => picker.current?.click()}><ImagePlus data-icon="inline-start" aria-hidden /> {image ? "Change image" : "Use my image"}</Button>
          {image && <>
            <div className="range-label"><span aria-hidden>Zoom</span><Slider label="Zoom" value={[image.edit.zoom]} min={1} max={3} step={.05}
              onValueChange={(next) => editImage({ zoom: Array.isArray(next) ? next[0] : next as number })} /></div>
            <label className="check-label"><Checkbox checked={image.edit.fit === "contain"} onCheckedChange={(whole) => editImage({ fit: whole ? "contain" : "cover", zoom: 1, x: 0, y: 0 })} /> Show whole image</label>
            <p className="status-message">Drag the preview to move the image. Pinch or scroll to zoom.</p>
            <Button variant="ghost" onClick={() => { releaseCanvas(image.canvas); change((current) => ({ ...current, image: undefined })); }}>Remove image</Button>
          </>}
          {/* The color is only visible without an image, or around a whole image. */}
          {(!image || image.edit.fit === "contain") && <div className="color-picker">
            <ToggleGroup className="w-full *:flex-1" aria-label="Fill" value={[gradient ? "gradient" : "solid"]} onValueChange={([value]) => { if (value) setGradient(value === "gradient"); }}>
              <ToggleGroupItem value="solid" variant="outline" className={pressed}>Solid</ToggleGroupItem>
              <ToggleGroupItem value="gradient" variant="outline" className={pressed}>Gradient</ToggleGroupItem>
            </ToggleGroup>
            {gradient && <ToggleGroup className="w-full *:flex-1" aria-label="Gradient color to edit" value={[second ? "1" : "0"]} onValueChange={([value]) => { if (value) setSecond(value === "1"); }}>
              {[story.color, story.color2].map((value, index) => <ToggleGroupItem key={index} value={String(index)} variant="outline" className={pressed}>
                <span className="chip" style={{ background: value }} aria-hidden /> Color {index + 1}</ToggleGroupItem>)}
            </ToggleGroup>}
            <HexColorPicker color={color} onChange={setColor} />
            <ToggleGroup className="swatches w-full flex-wrap" aria-label="Preset colors" value={[color]} onValueChange={([value]) => { if (value) setColor(value); }}>
              {swatches.map((value) => <ToggleGroupItem key={value} value={value} style={{ background: value }} aria-label={`Use color ${value}`}
                className="size-7 min-w-7 rounded-full border border-input p-0 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ring" />)}
            </ToggleGroup>
            <HexColorInput className="h-9 w-full rounded-lg border border-input bg-card px-2.5 font-mono text-sm uppercase outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="Hex color" prefixed color={color} onChange={setColor} />
          </div>}
        </>}
        {error && <p className="status-message" role="alert">{error}</p>}
        <Button className="sticky bottom-0 mt-auto shrink-0" onClick={close}>Done</Button>
      </div>
    </div>
  </>;
}
