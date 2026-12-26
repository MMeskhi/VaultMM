"use client";

import { type KeyboardEvent, memo, useRef, useState } from "react";
import { type Disc, parseTracks } from "@/catalog/album";

const empty = { title: "", duration: "" };
const input = "min-w-0 w-full border border-rule bg-field p-2.5 text-base";
const row =
  "grid grid-cols-[1.3rem_minmax(0,1fr)_4.5rem_2.25rem_2rem] sm:grid-cols-[2rem_minmax(0,1fr)_5rem_2.75rem_2.75rem] items-center gap-1 sm:gap-3";

type Track = Disc["tracks"][number];

export const Tracklist = memo(function Tracklist({
  disc,
  tracks,
  onChange,
}: {
  disc: number;
  tracks?: Disc["tracks"];
  onChange: (tracks: Track[]) => void;
}) {
  const [rows, setRows] = useState(() =>
    (tracks?.length ? tracks : [empty]).map((track, id) => ({ track, id })),
  );
  const nextId = useRef(rows.length);
  const list = useRef<HTMLDivElement>(null);
  function update(next: typeof rows) {
    setRows(next);
    onChange(
      next.map((r) => r.track).filter((t) => t.title.trim() || t.duration),
    );
  }
  function focus(index: number) {
    requestAnimationFrame(() =>
      list.current
        ?.querySelectorAll<HTMLInputElement>("[data-title]")
        [index]?.focus(),
    );
  }
  function add() {
    if (rows.length >= 150) return;
    setRows([...rows, { track: empty, id: nextId.current++ }]);
    focus(rows.length);
  }
  function replace(index: number, tracks: Track[]) {
    const inserted = tracks.map((track) => ({ track, id: nextId.current++ }));
    const next = [
      ...rows.slice(0, index),
      ...inserted,
      ...rows.slice(index + 1),
    ];
    update(next.length ? next : [{ track: empty, id: nextId.current++ }]);
    const target = inserted.length
      ? index + inserted.length - 1
      : Math.min(index, next.length - 1);
    focus(Math.max(0, target));
  }

  return (
    <div ref={list}>
      <div aria-hidden="true" className={`${row} label mt-3 text-muted`}>
        <span>#</span>
        <span>Track title</span>
        <span>Duration</span>
      </div>
      {rows.map(({ track, id }, index) => (
        <TrackRow
          key={id}
          track={track}
          setTrack={(changed) =>
            update(
              rows.map((r) => (r.id === id ? { ...r, track: changed } : r)),
            )
          }
          index={index}
          disc={disc}
          count={rows.length}
          next={() => focus(index + 1)}
          add={add}
          replace={(tracks) => replace(index, tracks)}
        />
      ))}
      <button
        type="button"
        className="mt-2 min-h-11 text-sm font-medium hover:text-focus"
        disabled={rows.length >= 150}
        onClick={add}
      >
        + Add track
      </button>
    </div>
  );
});

function TrackRow({
  track,
  setTrack,
  index,
  disc,
  count,
  next,
  add,
  replace,
}: {
  track: Track;
  setTrack: (value: Track) => void;
  index: number;
  disc: number;
  count: number;
  next: () => void;
  add: () => void;
  replace: (tracks: Track[]) => void;
}) {
  const label = `Disc ${disc} track ${index + 1}`;
  function advance(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (index + 1 < count) next();
    else if (track.title.trim()) add();
  }
  return (
    <div className={`${row} mt-2`}>
      <span className="font-mono text-sm text-muted">{index + 1}</span>
      <input
        data-title=""
        name={`track-${disc}`}
        className={input}
        aria-label={`${label} title`}
        placeholder="Track title"
        maxLength={300}
        required={Boolean(track.duration)}
        value={track.title}
        onChange={(e) => setTrack({ ...track, title: e.target.value })}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (track.title || track.duration || !text.trim().includes("\n"))
            return;
          e.preventDefault();
          const pasted = parseTracks(text);
          if (count - 1 + pasted.length > 150) {
            e.currentTarget.setCustomValidity(
              "A disc can have up to 150 tracks.",
            );
            e.currentTarget.reportValidity();
            e.currentTarget.setCustomValidity("");
            return;
          }
          replace(pasted);
        }}
        onKeyDown={advance}
      />
      <input
        className={`${input} tabular-nums`}
        name={`duration-${disc}`}
        aria-label={`${label} duration (optional)`}
        placeholder="m:ss"
        pattern="[0-9]{1,3}:[0-5][0-9]"
        title="Minutes and seconds, e.g. 4:22"
        value={track.duration}
        onChange={(e) => setTrack({ ...track, duration: e.target.value })}
        onKeyDown={advance}
      />
      <button
        type="button"
        aria-pressed={!!track.favorite}
        aria-label={`Favorite ${label} ${track.title}`}
        disabled={!track.title.trim()}
        onClick={() => setTrack({ ...track, favorite: !track.favorite })}
        className="h-11 text-2xl text-muted hover:text-focus aria-pressed:text-focus disabled:opacity-35"
      >
        {track.favorite ? "★" : "☆"}
      </button>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        className="h-11 text-xl text-muted hover:text-focus disabled:opacity-30"
        disabled={count === 1 && !track.title && !track.duration}
        onClick={() => replace([])}
      >
        ×
      </button>
    </div>
  );
}
