"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import { type Disc, parseTracks } from "@/catalog/album";

const empty = { title: "", duration: "" };
const input = "min-w-0 w-full border border-rule bg-white/50 p-2.5 text-base";
const row =
  "grid grid-cols-[2rem_minmax(0,1fr)_5rem_2.75rem] items-center gap-1 sm:gap-3";

export function Tracklist({
  disc,
  tracks,
}: {
  disc: number;
  tracks: Disc["tracks"];
}) {
  const [rows, setRows] = useState(() =>
    (tracks.length ? tracks : [empty]).map((track, id) => ({ ...track, id })),
  );
  const nextId = useRef(rows.length);
  const list = useRef<HTMLDivElement>(null);
  function focus(index: number) {
    requestAnimationFrame(() =>
      list.current
        ?.querySelectorAll<HTMLInputElement>("[data-title]")
        [index]?.focus(),
    );
  }
  function add() {
    if (rows.length >= 150) return;
    setRows([...rows, { ...empty, id: nextId.current++ }]);
    focus(rows.length);
  }
  const filled = rows
    .filter((track) => track.title.trim() || track.duration)
    .map(({ title, duration }) => ({ title: title.trim(), duration }));
  return (
    <div ref={list}>
      <input
        type="hidden"
        name={`tracks-${disc - 1}`}
        value={JSON.stringify(filled)}
      />
      <div aria-hidden="true" className={`${row} label mt-3 text-muted`}>
        <span>#</span>
        <span>Track title</span>
        <span>Duration</span>
      </div>
      {rows.map((track, index) => {
        const label = `Disc ${disc} track ${index + 1}`;
        function advance(e: KeyboardEvent<HTMLInputElement>) {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (index + 1 < rows.length) focus(index + 1);
          else if (track.title.trim()) add();
        }
        function update(change: Partial<typeof empty>) {
          setRows(
            rows.map((r) => (r.id === track.id ? { ...r, ...change } : r)),
          );
        }
        return (
          <div key={track.id} className={`${row} mt-2`}>
            <span className="font-mono text-sm text-muted">{index + 1}</span>
            <input
              data-title=""
              className={input}
              aria-label={`${label} title`}
              placeholder="Track title"
              maxLength={300}
              required={Boolean(track.duration)}
              value={track.title}
              onChange={(e) => update({ title: e.target.value })}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                if (
                  track.title ||
                  track.duration ||
                  !text.trim().includes("\n")
                )
                  return;
                e.preventDefault();
                const pasted = parseTracks(text);
                if (rows.length - 1 + pasted.length > 150) {
                  e.currentTarget.setCustomValidity(
                    "A disc can have up to 150 tracks.",
                  );
                  e.currentTarget.reportValidity();
                  e.currentTarget.setCustomValidity("");
                  return;
                }
                setRows([
                  ...rows.slice(0, index),
                  ...pasted.map((t) => ({ ...t, id: nextId.current++ })),
                  ...rows.slice(index + 1),
                ]);
                focus(index + pasted.length - 1);
              }}
              onKeyDown={advance}
            />
            <input
              className={`${input} tabular-nums`}
              aria-label={`${label} duration (optional)`}
              placeholder="m:ss"
              pattern="[0-9]{1,3}:[0-5][0-9]"
              title="Minutes and seconds, e.g. 4:22"
              value={track.duration}
              onChange={(e) => update({ duration: e.target.value })}
              onKeyDown={advance}
            />
            <button
              type="button"
              aria-label={`Remove ${label}`}
              className="size-11 text-xl text-muted hover:text-focus disabled:opacity-30"
              disabled={rows.length === 1 && !track.title && !track.duration}
              onClick={() => {
                setRows(
                  rows.length === 1
                    ? [{ ...empty, id: track.id }]
                    : rows.filter((r) => r.id !== track.id),
                );
                focus(Math.max(0, Math.min(index, rows.length - 2)));
              }}
            >
              ×
            </button>
          </div>
        );
      })}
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
}
