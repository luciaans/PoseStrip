"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Check, LayoutGrid, X } from "lucide-react";
import { SampleFrame } from "@/components/site";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { frameCollections, type Frame } from "@/core/frames";

// The collection name is part of the searched text, so "f1" or "cat" finds frames that do not say so.
const collectionOf = new Map(frameCollections.flatMap((group) => group.items.map((frame) => [frame.id, group.value])));
const searchText = (frame: Frame) => `${frame.name} ${frame.layout} ${collectionOf.get(frame.id)}`.toLowerCase();

function Thumbnail({ frame, height }: { frame: Frame; height: string }) {
  return <span className="block" style={{ width: `min(100%, calc(${height} * ${frame.canvas.width / frame.canvas.height}))` }}><SampleFrame frame={frame} /></span>;
}

// Arrow keys move between cards by where they are on screen, across collections and column counts.
function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  const cards = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-frame]")];
  const at = cards.indexOf(event.target as HTMLButtonElement);
  if (at < 0) return;
  const from = cards[at].getBoundingClientRect();
  let next: HTMLButtonElement | undefined;
  if (event.key === "ArrowLeft") next = cards[at - 1];
  else if (event.key === "ArrowRight") next = cards[at + 1];
  else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    const down = event.key === "ArrowDown" ? 1 : -1;
    const distance = (card: Element) => {
      const box = card.getBoundingClientRect();
      return [(box.top - from.top) * down, Math.abs(box.left - from.left)];
    };
    next = cards.filter((card) => distance(card)[0] > 1)
      .sort((a, b) => distance(a)[0] - distance(b)[0] || distance(a)[1] - distance(b)[1])[0];
  } else return;
  event.preventDefault();
  next?.focus();
}

export function FramePicker({ frame, available, disabled, onChange }: { frame: Frame; available: Frame[]; disabled: boolean; onChange: (next: Frame) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("");
  const popup = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const collections = frameCollections
    .map((group) => ({ ...group, items: group.items.filter((item) => available.includes(item)) }))
    .filter((group) => group.items.length);
  const needle = query.trim().toLowerCase();
  // A search always covers every collection.
  const shown = needle ? "All" : tab;
  const groups = collections
    .filter((group) => shown === "All" || group.value === shown)
    .map(({ value, items }) => ({ value, items: items.filter((item) => searchText(item).includes(needle)) }))
    .filter((group) => group.items.length);

  function toggle(next: boolean) {
    // Every opening starts on the collection of the current frame.
    if (next) { setQuery(""); setTab(collectionOf.get(frame.id) ?? "All"); }
    setOpen(next);
  }

  function choose(next: Frame) {
    setOpen(false);
    if (next !== frame) onChange(next);
  }

  return <Dialog open={open} onOpenChange={toggle}
    onOpenChangeComplete={(next) => { if (next) list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" }); }}>
    {/* A real dialog trigger, so Base UI knows when it was opened by touch. */}
    <DialogTrigger data-value={frame.id} disabled={disabled} render={<Button variant="outline" className="mb-3 h-auto w-full justify-start gap-3 py-2 text-left whitespace-normal" />}>
      <span className="grid h-14 w-12 shrink-0 place-items-center"><Thumbnail frame={frame} height="3.5rem" /></span>
      <span className="grid min-w-0 flex-1">
        <span className="text-xs font-normal text-muted-foreground">Choose your frame</span>
        <span className="truncate">{frame.name}</span>
        <span className="text-xs font-normal text-muted-foreground">{frame.layout}</span>
      </span>
      <LayoutGrid className="text-muted-foreground" aria-hidden />
    </DialogTrigger>

      {/* A touch opening focuses the popup, so the keyboard does not cover the frames. */}
      <DialogContent ref={popup} initialFocus={(type) => type === "touch" ? popup.current : search.current} showCloseButton={false}
        className="flex h-[85dvh] flex-col gap-3 sm:max-w-4xl max-[690px]:top-0 max-[690px]:left-0 max-[690px]:h-dvh max-[690px]:max-w-none max-[690px]:translate-x-0 max-[690px]:translate-y-0 max-[690px]:rounded-none">
        <div className="flex items-center justify-between">
          <DialogTitle>Choose your frame</DialogTitle>
          <DialogClose render={<Button variant="ghost" size="icon" className="size-11" aria-label="Close frame list" />}><X aria-hidden /></DialogClose>
        </div>
        <Input ref={search} type="search" className="h-10 shrink-0" aria-label="Search frames" placeholder="Search all frames"
          value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown") return;
            e.preventDefault();
            list.current?.querySelector<HTMLButtonElement>("button[data-frame]")?.focus();
          }} />
        {collections.length > 1 && <ToggleGroup aria-label="Collections" variant="outline" spacing={1.5} className="w-full flex-wrap" value={[shown]}
          onValueChange={([next]) => { if (next !== undefined) { setQuery(""); setTab(String(next)); list.current?.scrollTo(0, 0); } }}>
          {[{ value: "All", short: "All" }, ...collections].map(({ value, short }) => <ToggleGroupItem key={value} value={value}
            className="rounded-lg px-3 pointer-coarse:h-10 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">{short}</ToggleGroupItem>)}
        </ToggleGroup>}
        <div ref={list} onKeyDown={moveFocus} className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-[env(safe-area-inset-bottom)]">
          {!groups.length && <p role="status" className="py-4 text-center text-muted-foreground">No frame matches that search.</p>}
          {groups.map((group) => <section key={group.value} aria-label={group.value}>
            <h3 className="py-2 text-xs font-medium text-muted-foreground">{group.value}</h3>
            <div className="grid grid-cols-4 gap-2 max-[690px]:grid-cols-2">
              {group.items.map((item) => <button key={item.id} type="button" data-frame={item.id} aria-current={item === frame || undefined} onClick={() => choose(item)}
                className="relative flex scroll-m-2 flex-col items-center gap-1.5 rounded-lg p-2 text-center outline-none ring-inset hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-current:bg-accent aria-current:font-medium aria-current:ring-2 aria-current:ring-ring">
                <span className="grid h-40 w-full place-items-center"><Thumbnail frame={item} height="10rem" /></span>
                <span className="line-clamp-2 leading-tight">{item.name}</span>
                <span className="text-xs font-normal text-muted-foreground">{item.layout}</span>
                {item === frame && <span aria-hidden className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-3.5" /></span>}
              </button>)}
            </div>
          </section>)}
        </div>
      </DialogContent>
  </Dialog>;
}
