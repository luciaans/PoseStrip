"use client";

import { useRef, useState } from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { X } from "lucide-react";
import { SampleFrame } from "@/components/site";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxGroup, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, ComboboxTrigger } from "@/components/ui/combobox";
import { frameCollections, type Frame } from "@/core/frames";

type Group = { value: string; items: Frame[] };

// The collection name is part of the searched text, so "f1" or "cat" finds frames that do not say so.
const collectionOf = new Map(frameCollections.flatMap((group) => group.items.map((frame) => [frame.id, group.value])));
const searchText = (frame: Frame) => `${frame.name} ${frame.layout} ${collectionOf.get(frame.id)}`;

export function FramePicker({ frame, available, disabled, onChange }: { frame: Frame; available: Frame[]; disabled: boolean; onChange: (next: Frame) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const { contains } = ComboboxPrimitive.useFilter();
  const collections = frameCollections
    .map((group) => ({ ...group, items: group.items.filter((item) => available.includes(item)) }))
    .filter((group) => group.items.length);
  // A search always covers every collection.
  const shown = query.trim() ? "All" : tab;
  const groups: Group[] = collections
    .filter((group) => shown === "All" || group.value === shown)
    .map(({ value, items }) => ({ value, items: items.filter((item) => contains(searchText(item), query.trim())) }))
    .filter((group) => group.items.length);

  return <div className="frame-select">
    <Combobox items={groups} filter={null} grid value={frame} onValueChange={(next: Frame | null) => { if (next) onChange(next); }}
      inputValue={query} onInputValueChange={setQuery} itemToStringLabel={searchText} disabled={disabled} modal
      onOpenChangeComplete={(next) => { if (next) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }}
      open={open} onOpenChange={(next) => {
        // Every opening starts on the collection of the current frame.
        if (next) { setQuery(""); setTab(collectionOf.get(frame.id) ?? "All"); }
        setOpen(next);
      }}>
      <ComboboxPrimitive.Label>Frame</ComboboxPrimitive.Label>
      <ComboboxTrigger data-value={frame.id} render={<Button variant="outline" className="h-10 min-w-0 flex-1 justify-between pointer-coarse:h-11" />}>
        <span className="truncate">{frame.name} <span className="font-normal text-muted-foreground">· {frame.layout}</span></span>
      </ComboboxTrigger>
      <ComboboxContent align="end" aria-label="Choose a frame"
        className="frame-popup flex w-120 flex-col max-[690px]:h-dvh max-[690px]:max-h-none max-[690px]:w-screen max-[690px]:max-w-none max-[690px]:rounded-none">
        <div className="flex items-center gap-2 p-2">
          <ComboboxInput className="h-10 min-w-0 flex-1" showTrigger={false} aria-label="Search frames" placeholder="Search all frames" />
          <Button variant="ghost" size="icon" className="size-11 min-[691px]:hidden" aria-label="Close frame list" onClick={() => setOpen(false)}><X aria-hidden /></Button>
        </div>
        {collections.length > 1 && <ToggleGroup aria-label="Collections" variant="outline" spacing={1.5} className="w-full flex-wrap px-2 pb-2" value={[shown]}
          onValueChange={([next]) => { if (next !== undefined) { setQuery(""); setTab(String(next)); list.current?.scrollTo(0, 0); } }}>
          {[{ value: "All", short: "All" }, ...collections].map(({ value, short }) => <ToggleGroupItem key={value} value={value}
            className="rounded-full px-3 pointer-coarse:h-10 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">{short}</ToggleGroupItem>)}
        </ToggleGroup>}
        <ComboboxEmpty>No frame matches that search.</ComboboxEmpty>
        <ComboboxList ref={list} className="max-h-[min(26rem,calc(var(--available-height)-7.5rem))] min-h-0 px-2 pt-0 max-[690px]:max-h-none max-[690px]:flex-1 max-[690px]:pb-[env(safe-area-inset-bottom)]">
          {(group: Group) => <ComboboxGroup key={group.value} items={group.items}>
            <ComboboxLabel className="sticky top-0 z-10 bg-popover">{group.value}</ComboboxLabel>
            {Array.from({ length: Math.ceil(group.items.length / 2) }, (_, row) => <ComboboxPrimitive.Row key={row} className="grid grid-cols-2 gap-2 pb-2">
              {group.items.slice(row * 2, row * 2 + 2).map((item) => <FrameCard key={item.id} frame={item} />)}
            </ComboboxPrimitive.Row>)}
          </ComboboxGroup>}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  </div>;
}

function FrameCard({ frame }: { frame: Frame }) {
  // The text color override keeps the highlight style from recoloring the lettering on the frame art.
  return <ComboboxItem value={frame}
    className="h-full scroll-mt-8 flex-col justify-start gap-1.5 p-2 text-center ring-inset not-data-[variant=destructive]:data-highlighted:**:text-[inherit] aria-selected:bg-accent aria-selected:font-medium aria-selected:ring-2 aria-selected:ring-ring [&>span.absolute]:top-2 [&>span.absolute]:size-5 [&>span.absolute]:rounded-full [&>span.absolute]:bg-primary [&>span.absolute]:text-primary-foreground">
    <span className="grid h-28 w-full place-items-center max-[690px]:h-40">
      <span className="block [--thumb:7rem] max-[690px]:[--thumb:10rem]" style={{ width: `min(100%, calc(var(--thumb) * ${frame.canvas.width / frame.canvas.height}))` }}><SampleFrame frame={frame} /></span>
    </span>
    <span className="line-clamp-2 leading-tight">{frame.name}</span>
    <span className="text-xs font-normal text-muted-foreground">{frame.layout}</span>
  </ComboboxItem>;
}
