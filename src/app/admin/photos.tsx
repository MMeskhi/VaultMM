import dynamic from "next/dynamic";
import Image from "next/image";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { AlbumInput } from "@/catalog/album";
import { layoutPlan } from "@/catalog/packaging";
import { photoFrame } from "@/catalog/photo-frame";
import { Reader, type ReaderHandle } from "@/components/player/reader";
import { Button } from "@/components/ui/button";
import type { Entry } from "@/db/catalog";
import { captureQueue } from "./capture";
import { PhotoGuide } from "./photo-guide";
import type { FramedPhoto } from "./photo-studio";

const PhotoStudio = dynamic(() =>
  import("./photo-studio").then((m) => m.PhotoStudio),
);
const SplitBooklet = dynamic(() =>
  import("./split-booklet").then((m) => m.SplitBooklet),
);

export type Source = { release: string; image: string };
// A single-surface removal protects the whole slot. Booklet pages are
// independent, so removing one scan should not block the rest of the book.
export function artworkKey(role: string, source?: Source) {
  return role === "Booklet" && source ? `Booklet/${source.image}` : role;
}
export type Staged = FramedPhoto & {
  key: string;
  archive?: Source;
  pageId?: string;
  automatic?: boolean;
  review?: string;
};
type Picture = Staged & { url: string };
type View = Picture | { id: string; url: string };
function pageId(p: View) {
  return "id" in p ? p.id : (p.pageId ?? p.url);
}
type Session = {
  replace?: string;
  key: string;
  files: File[];
  index: number;
  guide?: string[];
  previous?: Picture;
  archive?: Source;
};
const noPhotos: Entry["artwork"] = [];

export function usePhotos(
  existing: Entry["artwork"] = noPhotos,
  ignored: string[] = [],
  jewelInsert = false,
) {
  const [pageOrder, setPageOrder] = useState<string[]>([]);
  const [selected, select] = useState("Front");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [lastSplit, setLastSplit] = useState<{
    original: View;
    pair: Picture[];
    before: string[];
    order: string[];
  }>();
  const [dismissed, setDismissed] = useState<string[]>(ignored);
  const [removed, setRemoved] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState("");
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const active = urls.current;
    return () => {
      for (const url of active) URL.revokeObjectURL(url);
    };
  }, []);
  useEffect(() => {
    for (const url of urls.current)
      if (!pictures.some((p) => p.url === url)) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
      }
  }, [pictures]);
  // Replacements inherit the saved page ID until committed. New pages
  // retain their first local ID across recrops and recovery.
  const byRole = useMemo(() => {
    const groups = new Map<string, View[]>();
    function append(key: string, photo: View) {
      const group = groups.get(key);
      if (group) group.push(photo);
      else groups.set(key, [photo]);
    }
    const replacements = new Map(
      pictures.filter((p) => p.key === "Booklet").map((p) => [p.pageId, p]),
    );
    for (const { id, role } of existing) {
      const replacement = role === "Booklet" && replacements.get(id);
      if (replacement) {
        append(role, replacement);
        replacements.delete(id);
        continue;
      }
      if (!removed.includes(id))
        append(role, { id, url: `/artwork/${id}?preview` });
    }
    for (const photo of pictures) {
      if (photo.key === "Booklet") {
        if (replacements.has(photo.pageId)) append(photo.key, photo);
      } else groups.set(photo.key, [photo]);
    }
    if (pageOrder.length) {
      const rank = new Map(pageOrder.map((id, i) => [id, i]));
      groups
        .get("Booklet")
        ?.sort(
          (a, b) =>
            (rank.get(pageId(a)) ?? rank.size) -
            (rank.get(pageId(b)) ?? rank.size),
        );
    }
    return groups;
  }, [existing, removed, pictures, pageOrder]);
  function views(key: string) {
    return byRole.get(key) ?? [];
  }
  // A booklet can supply the reverse of the insert without a second upload.
  // Keep the actual photo lists distinct for edits, removal and saving.
  function surface(role: string) {
    return (
      views(role)[0] ??
      (jewelInsert && role === "Inside cover"
        ? views("Booklet").at(-1)
        : undefined)
    );
  }
  function missing(roles: string[]) {
    return captureQueue(roles, (role) => !!surface(role), pictures.length);
  }
  function guide(roles: string[]) {
    const queue = missing(roles);
    if (session || !queue.length) return;
    setError("");
    setReviewing(false);
    select(queue[0]);
    setSession({ key: queue[0], files: [], index: 0, guide: queue });
  }
  function advance() {
    if (!session) return;
    const index = session.index + 1;
    const key = session.guide?.[index];
    if (key) {
      select(key);
      setSession({ ...session, key, index });
    } else if (index < session.files.length) setSession({ ...session, index });
    else setSession(undefined);
  }
  function start(
    key: string,
    files?: File[],
    previous?: Picture,
    archive?: Source,
    replace?: string,
  ) {
    if (session || files?.length === 0) return;
    setError("");
    if (key !== "Booklet" && files && files.length > 1)
      return setError("Choose one photo for this view.");
    if (files?.some((file) => file.type && !file.type.startsWith("image/")))
      return setError("Choose image files.");
    if (
      !previous &&
      !pictures.some((p) => replace && p.pageId === replace) &&
      (files?.length ?? 1) +
        pictures.filter((p) => key === "Booklet" || p.key !== key).length >
        40
    )
      return setError("Save up to 40 photos at a time.");
    setSession({
      key,
      files: files ?? [],
      index: 0,
      previous,
      replace,
      archive: previous?.archive ?? archive,
    });
  }
  function restore(
    staged: Staged[],
    deleted: string[],
    ignored: string[] = [],
    order: string[] = [],
  ) {
    setPageOrder(order);
    setDismissed(ignored);
    setRemoved(deleted);
    setPictures(
      staged.map((p) => {
        const url = URL.createObjectURL(p.file);
        urls.current.add(url);
        return { ...p, url, pageId: p.pageId ?? url };
      }),
    );
  }
  function stage(photo: Staged) {
    const url = URL.createObjectURL(photo.file);
    urls.current.add(url);
    setPictures((old) =>
      old.length >= 40 ||
      old.some((p) => photo.key !== "Booklet" && p.key === photo.key)
        ? old
        : [...old, { ...photo, url, pageId: url }],
    );
  }
  function splitPage(
    page: View,
    halves: readonly [FramedPhoto, FramedPhoto],
    archive?: Source,
  ) {
    const order = views("Booklet").map(pageId);
    const index = order.indexOf(pageId(page));
    if (index < 0)
      throw Error("This page has changed. Reopen the scan to split it.");
    const remaining = pictures.filter((p) => p !== page);
    if (
      remaining.length + 2 > 40 ||
      [...remaining, ...halves].reduce((n, p) => n + p.file.size, 0) >
        39 * 1024 * 1024
    )
      throw Error("Photo limit reached. Save this batch before splitting.");
    const pair = halves.map((half, i) => {
      const url = URL.createObjectURL(half.file);
      urls.current.add(url);
      // Inherit the original position and saved replacement ID on the left.
      return {
        ...half,
        key: "Booklet",
        archive,
        url,
        pageId: i === 0 ? pageId(page) : url,
      };
    });
    order.splice(index, 1, ...pair.map(pageId));
    setPictures(
      "id" in page
        ? [...remaining, ...pair]
        : pictures.flatMap((p) => (p === page ? pair : [p])),
    );
    setPageOrder(order);
    setLastSplit({ original: page, pair, before: pageOrder, order });
  }
  function undoSplit() {
    if (!lastSplit) return;
    const { original, pair, before } = lastSplit;
    const previous = pictures.filter((p) => !pair.includes(p));
    if (!("id" in original)) {
      const url = URL.createObjectURL(original.file);
      urls.current.add(url);
      previous.splice(pictures.indexOf(pair[0]), 0, { ...original, url });
    }
    setPictures(previous);
    setPageOrder(before);
    setLastSplit(undefined);
  }
  function movePage(page: View, step: number) {
    const order = views("Booklet").map(pageId);
    const i = order.indexOf(pageId(page));
    if (i < 0 || !order[i + step]) return;
    [order[i], order[i + step]] = [order[i + step], order[i]];
    setPageOrder(order);
  }
  function accept(photo: FramedPhoto) {
    if (!session) return;
    const { key, files, index, previous } = session;
    const url = URL.createObjectURL(photo.file);
    urls.current.add(url);
    const picture = {
      ...photo,
      key,
      url,
      pageId: session.replace ?? previous?.pageId ?? url,
      archive: photo.source === files[index] ? session.archive : undefined,
    };
    setPictures((old) => {
      const target =
        previous ??
        (session.replace
          ? old.find((p) => p.pageId === session.replace)
          : undefined);
      if (target) return old.map((p) => (p === target ? picture : p));
      return [
        ...old.filter((p) => key === "Booklet" || p.key !== key),
        picture,
      ];
    });
    advance();
  }
  return {
    selected,
    guide,
    missing,
    advance,
    reviewing,
    setReviewing,
    select,
    pictures,
    removed,
    processing: !!session,
    session,
    cancel: () => setSession(undefined),
    views,
    surface,
    start,
    accept,
    restore,
    stage,
    dismissed,
    setDismissed,
    movePage,
    splitPage,
    undoSplit:
      lastSplit?.order === pageOrder &&
      lastSplit.pair.every((p) => pictures.includes(p))
        ? undoSplit
        : undefined,
    pageOrder,
    error,
    setError,
    setRemoved,
    setPictures,
    existing,
  };
}

export function Photos({
  archive,
  title,
  artist,
  release,
  saved,
  onReview,
  allowGuide,
  roles,
  packaging,
  layout,
  count,
  photos,
}: {
  archive: ReactNode;
  title: string;
  artist: string;
  release?: string;
  saved?: Record<string, Source>;
  onReview: () => void;
  allowGuide: boolean;
  roles: string[];
  packaging: AlbumInput["packaging"];
  layout: AlbumInput["layout"];
  count: number;
  photos: ReturnType<typeof usePhotos>;
}) {
  const { selected, select } = photos;
  const [over, setOver] = useState(false);
  const [split, setSplit] = useState<View>();
  const { session } = photos;
  const stream = useRef<MediaStream | null>(null);
  const guided = session?.guide;
  const more =
    !!session && session.index + 1 < (guided ?? session.files).length;
  useEffect(
    () => () => {
      if (guided) {
        for (const track of stream.current?.getTracks() ?? []) track.stop();
        stream.current = null;
      }
    },
    [guided],
  );
  function review() {
    photos.cancel();
    photos.setReviewing(true);
    onReview();
  }
  const remaining = photos.missing(roles).length;
  const reader = useRef<ReaderHandle>(null);
  const library = useRef<HTMLInputElement>(null);
  const { existing, removed, views, processing } = photos;
  const choices = [
    ...new Set([
      ...roles,
      "Booklet",
      ...existing.map((p) => p.role),
      ...photos.pictures.map((p) => p.key),
    ]),
  ];
  const role = choices.includes(selected) ? selected : "Front";
  const plan = layoutPlan(packaging, count, layout);
  const frame = photoFrame(packaging, role, count, plan);
  const current = views(role);
  const book = role === "Booklet";
  const readable =
    book &&
    (current.length > 0 ||
      (plan.jewelInsert && !!views("Inside cover").length));
  const scans = current.map((p) => ({
    id: "id" in p ? p.id : p.url,
    role,
    preview: p.url,
  }));
  const total = choices.reduce((n, k) => n + views(k).length, 0);
  const canAdd = roles.includes(role) || role === "Booklet";
  const undo = existing.filter(
    (p) => p.role === role && removed.includes(p.id),
  );
  const action =
    "min-h-11 rounded-full border border-rule px-4 text-sm hover:border-ink";
  return (
    <>
      {split && (
        <SplitBooklet
          src={"id" in split ? `${split.url}&split` : split.url}
          page={current.indexOf(split) + 1}
          cancel={() => setSplit(undefined)}
          apply={(halves) => {
            photos.splitPage(
              split,
              halves,
              "id" in split ? saved?.[split.id] : split.archive,
            );
            setSplit(undefined);
          }}
        />
      )}
      {session && (
        <PhotoStudio
          key={session.index}
          role={session.key}
          packaging={packaging}
          frame={photoFrame(packaging, session.key, count, plan)}
          file={session.files[session.index]}
          previous={session.previous}
          archive={Boolean(session.archive)}
          more={more}
          sharedCamera={guided ? stream : undefined}
          onSkip={
            guided ? () => (more ? photos.advance() : review()) : undefined
          }
          page={
            guided
              ? `View ${session.index + 1} of ${guided.length}`
              : session.files.length > 1
                ? `Page ${session.index + 1} of ${session.files.length}`
                : undefined
          }
          onUse={(photo) => {
            photos.accept(photo);
            if (guided && !more) review();
          }}
          onCancel={guided ? review : photos.cancel}
        />
      )}
      {readable && (
        <Reader
          ref={reader}
          title={title || "Untitled album"}
          artist={artist || "Artist"}
          jewelInsert={plan.jewelInsert}
          artwork={
            plan.jewelInsert
              ? [
                  ...scans,
                  ...["Front", "Inside cover"].flatMap((role) =>
                    views(role).map((p) => ({
                      id: "id" in p ? p.id : p.url,
                      role,
                      preview: p.url,
                    })),
                  ),
                ]
              : scans
          }
        />
      )}
      <fieldset disabled={processing} className="min-w-0">
        {remaining > 0 && allowGuide && (
          <Button
            variant="text"
            className="mb-3 text-focus"
            onClick={() => photos.guide(roles)}
          >
            Guided capture · {remaining} missing{" "}
            {remaining === 1 ? "view" : "views"} →
          </Button>
        )}
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-3xl">{role}</h2>
          <span className="label" aria-live="polite">
            {processing
              ? "Framing…"
              : book
                ? `${current.length} ${current.length === 1 ? "page" : "pages"}`
                : `${total} ${total === 1 ? "photo" : "photos"}`}
          </span>
        </div>
        {archive}
        {book && photos.undoSplit && (
          <div className="mb-2 flex items-center justify-between text-sm">
            <span role="status">Split into two pages.</span>
            <Button variant="text" onClick={photos.undoSplit}>
              Undo split
            </Button>
          </div>
        )}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: Drag and drop supplements the keyboard-accessible file picker. */}
        <div
          className={`border border-dashed p-4 text-center ${over ? "border-focus bg-signal/10" : "border-rule bg-white/40"}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(canAdd);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            if (canAdd) photos.start(role, Array.from(e.dataTransfer.files));
          }}
        >
          {readable && (
            <div className="mb-2 flex items-center justify-between gap-3 text-left text-sm">
              <p className="text-muted">
                {plan.jewelInsert
                  ? "Front and Inside cover scans are included automatically."
                  : packaging === "Digisleeve"
                    ? "The booklet sits inside the left panel."
                    : "Page 1 is the cover."}
              </p>
              <button
                type="button"
                className="min-h-11 whitespace-nowrap font-medium text-focus"
                aria-haspopup="dialog"
                onClick={() => reader.current?.open("Booklet")}
              >
                Read booklet ↗
              </button>
            </div>
          )}
          {role === "Inside cover" &&
            !current.length &&
            photos.surface(role) && (
              <p className="mb-3 text-sm text-muted">
                Using the last booklet page. Add a photo here only for a
                separate back cover.
              </p>
            )}
          {current.length > 0 && (
            <div
              className={
                book
                  ? "mb-4 max-h-[min(50dvh,28rem)] divide-y divide-rule overflow-auto border-y border-rule"
                  : "mb-3 grid max-h-80 gap-3 overflow-auto"
              }
            >
              {current.map((p, i) => (
                <div
                  key={p.url}
                  className={
                    book
                      ? "grid grid-cols-[28%_1fr] items-center gap-3 py-2 text-left"
                      : ""
                  }
                >
                  {book ? (
                    <button
                      type="button"
                      className="aspect-square bg-ink/5"
                      aria-haspopup="dialog"
                      onClick={() => reader.current?.open(scans[i].id)}
                    >
                      <Image
                        unoptimized
                        src={p.url}
                        alt={`Booklet ${i + 1}`}
                        width={180}
                        height={180}
                        className="size-full object-contain"
                      />
                    </button>
                  ) : (
                    <a href={p.url} target="_blank" rel="noreferrer">
                      <Image
                        unoptimized
                        src={p.url}
                        alt={`${role} ${i + 1}`}
                        width={460}
                        height={460}
                        className="mx-auto max-h-52 object-contain"
                      />
                    </a>
                  )}
                  <div
                    className={
                      book ? "flex flex-wrap items-center gap-x-3" : ""
                    }
                  >
                    {book && (
                      <div className="flex w-full items-center justify-between">
                        <p className="label">Page {i + 1}</p>
                        {current.length > 1 && (
                          <div className="flex">
                            {([-1, 1] as const).map((step) => (
                              <button
                                type="button"
                                key={step}
                                className="grid size-11 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-25"
                                disabled={!current[i + step]}
                                aria-label={`Move page ${i + 1} ${step === -1 ? "earlier" : "later"}`}
                                onClick={(e) => {
                                  const row = e.currentTarget;
                                  photos.movePage(p, step);
                                  requestAnimationFrame(() =>
                                    row.scrollIntoView({ block: "nearest" }),
                                  );
                                }}
                              >
                                <svg
                                  width="20"
                                  height="20"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.6"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                  className={step === 1 ? "rotate-180" : ""}
                                >
                                  <path d="M12 20V4m-7 7 7-7 7 7" />
                                </svg>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {(() => {
                      const source = "id" in p ? saved?.[p.id] : p.archive;
                      return source && source.release !== release ? (
                        <a
                          href={`https://musicbrainz.org/release/${source.release}`}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-xs text-focus underline"
                        >
                          From another edition ↗
                        </a>
                      ) : null;
                    })()}
                    {book && (
                      <button
                        type="button"
                        disabled={!allowGuide}
                        className="min-h-11 text-sm underline disabled:opacity-40"
                        aria-label={`Split page ${i + 1}`}
                        aria-haspopup="dialog"
                        onClick={() => setSplit(p)}
                      >
                        Split
                      </button>
                    )}
                    {!("id" in p) && canAdd && (
                      <button
                        type="button"
                        className={`min-h-11 text-sm underline ${book ? "" : "mr-4"}`}
                        onClick={() => photos.start(role, [p.source], p)}
                      >
                        Adjust crop
                      </button>
                    )}
                    {book && (
                      <label className="relative inline-flex min-h-11 cursor-pointer items-center text-sm underline focus-within:outline">
                        Replace
                        <input
                          type="file"
                          accept="image/*"
                          aria-label={`Replace page ${i + 1}`}
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file)
                              photos.start(
                                role,
                                [file],
                                undefined,
                                undefined,
                                pageId(p),
                              );
                          }}
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      className="min-h-11 text-sm underline"
                      onClick={() => {
                        if ("id" in p) photos.setRemoved([...removed, p.id]);
                        else {
                          photos.setDismissed((old) => [
                            ...old,
                            artworkKey(p.key, p.archive),
                          ]);
                          photos.setPictures((old) =>
                            old.filter((item) => item.url !== p.url),
                          );
                        }
                      }}
                    >
                      {"id" in p
                        ? "Remove"
                        : book
                          ? existing.some((item) => item.id === p.pageId)
                            ? "Undo replacement"
                            : "Discard"
                          : "Discard new photo"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {undo.length > 0 && (
            <button
              type="button"
              className="block mx-auto min-h-11 text-sm underline"
              onClick={() =>
                photos.setRemoved(
                  removed.filter((id) => !undo.some((p) => p.id === id)),
                )
              }
            >
              Undo removal ({undo.length})
            </button>
          )}
          {canAdd && (
            <>
              {!current.length && (
                <button
                  type="button"
                  className="w-full py-4 text-sm text-muted"
                  onClick={() => library.current?.click()}
                >
                  <PhotoGuide frame={frame} />
                  <span className="hidden sm:inline">
                    Drop {role === "Booklet" ? "pages" : "a photo"} here or{" "}
                  </span>
                  Choose {role.toLowerCase()} artwork
                </button>
              )}
              <p className="mx-auto mb-4 max-w-md text-sm">{frame.guide}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className={`${action} bg-ink text-paper`}
                  onClick={() => library.current?.click()}
                >
                  {role === "Booklet"
                    ? "Add pages"
                    : current.length
                      ? "Replace"
                      : "Choose file"}
                </button>
                <button
                  type="button"
                  className={`${action} inline-flex items-center gap-2`}
                  onClick={() => photos.start(role)}
                >
                  <svg
                    aria-hidden="true"
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path d="M2 6h4l2-3h4l2 3h4v11H2z" />
                    <circle cx="10" cy="11" r="3.5" />
                  </svg>
                  Take photo
                </button>
              </div>
              <input
                type="file"
                hidden
                ref={library}
                accept="image/*"
                multiple={role === "Booklet"}
                onChange={(e) => {
                  photos.start(role, Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
            </>
          )}
        </div>
        {photos.error && (
          <p role="alert" className="mt-2 text-focus">
            {photos.error}
          </p>
        )}
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {choices.map((k) => {
            const photo = photos.surface(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={k === role}
                className="border border-rule p-2 text-xs hover:border-ink aria-pressed:border-focus aria-pressed:bg-signal/10 aria-pressed:text-focus"
                onClick={() => {
                  select(k);
                  photos.setError("");
                }}
              >
                {photo ? (
                  <Image
                    unoptimized
                    src={photo.url}
                    alt=""
                    width={40}
                    height={40}
                    className="mx-auto mb-1 size-10 object-contain"
                  />
                ) : (
                  <PhotoGuide
                    small
                    frame={photoFrame(packaging, k, count, plan)}
                  />
                )}
                {k}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-sm text-muted">
          Photos upload when you save. Reorder new booklet pages before saving.
        </p>
      </fieldset>
    </>
  );
}
