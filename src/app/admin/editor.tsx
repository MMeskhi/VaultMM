"use client";

import dynamic from "next/dynamic";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { type AlbumInput, albumInput } from "@/catalog/album";
import { initialAlbum, type Release } from "@/catalog/editor";
import { layoutPlan, slots } from "@/catalog/packaging";
import type { Copy } from "@/components/player/model";
import { spineDetails } from "@/components/player/spine";
import { Button } from "@/components/ui/button";
import type { Entry, OwnedCopy } from "@/db/catalog";
import { Archive, BackLookup } from "./artwork";
import { AutoArtwork, useAutoArtwork } from "./auto-artwork";
import { Duplicates } from "./duplicates";
import styles from "./editor.module.css";
import { Identify } from "./identify";
import { Cover, Overview } from "./overview";
import { artworkKey, Photos, usePhotos } from "./photos";
import { useRecovery, useSession } from "./recovery";
import { type Section, Sections } from "./sections";
import { uploadPhoto } from "./upload-photo";

const Viewer = dynamic(
  () => import("@/components/player/viewer").then((m) => m.Viewer),
  {
    loading: () => (
      <p className="bg-paper p-6" role="status">
        Preparing preview...
      </p>
    ),
  },
);

type Screen = Section | "Overview" | "Identify" | "Artwork" | "Visibility";
type Action = "save" | "next" | "publish" | "unpublish";
type Props = { entry?: Entry; hosted: boolean; copies: OwnedCopy[] };

export function Editor({ entry, hosted, copies }: Props) {
  const [initial] = useState(() => initialAlbum(entry));
  const [alternatives, setAlternatives] = useState<Release[]>([]);
  const [album, setAlbum] = useState(initial);
  const [screen, setScreen] = useState<Screen>(entry ? "Overview" : "Identify");
  const [scanFile, setFile] = useState<File>();
  const [code, setCode] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState("");
  const [permission, setPermission] = useState(false);
  const [preview, setPreview] = useState<Copy>();
  const dialog = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const [swapped, setSwapped] = useState(false);
  const artwork = useMemo(
    () =>
      swapped
        ? entry?.artwork.map((p) => {
            if (p.role === "Inside left") return { ...p, role: "Inside right" };
            if (p.role === "Inside right") return { ...p, role: "Inside left" };
            return p;
          })
        : entry?.artwork,
    [entry, swapped],
  );
  const photos = usePhotos(
    artwork,
    entry?.dismissedArtwork,
    layoutPlan(album.packaging, album.discs.length, album.layout).jewelInsert,
  );
  const { pictures, removed, dismissed, pageOrder } = photos;
  const auto = useAutoArtwork(album, photos, entry?.artworkSources, () =>
    setSwapped((v) => !v),
  );
  const [queued, setQueued] = useState<Action>();
  const resumeSave = useEffectEvent((action: Action) => {
    setQueued(undefined);
    void save(action);
  });
  useEffect(() => {
    if (queued && !auto.loading) resumeSave(queued);
  }, [queued, auto.loading]);
  const updated = entry?.updated.toISOString();
  const initialJSON = useMemo(() => JSON.stringify(initial), [initial]);
  const changed = useMemo(
    () => initial !== album && initialJSON !== JSON.stringify(album),
    [initial, initialJSON, album],
  );
  const dirty = Boolean(
    swapped ||
      pageOrder.length ||
      pictures.length ||
      removed.length ||
      scanFile ||
      changed,
  );
  const snapshot = useMemo(
    () => ({
      album,
      pictures,
      removed,
      dismissed,
      pageOrder,
      swapped,
      updated,
      scanFile,
    }),
    [
      album,
      pictures,
      removed,
      dismissed,
      pageOrder,
      swapped,
      updated,
      scanFile,
    ],
  );
  const recovery = useRecovery(
    (hosted ? "owner:" : "local:") + (entry?.id ?? "new"),
    snapshot,
    dirty,
  );
  const session = useSession();
  const drafts = useMemo(
    () => new Map(copies.filter((c) => !c.published).map((c) => [c.id, c])),
    [copies],
  );
  const recent = session.ids.flatMap((id) => drafts.get(id) ?? []);
  const others = useMemo(
    () => copies.filter((c) => c.id !== entry?.id),
    [copies, entry],
  );
  const roles = slots(album.packaging, album.discs.length, album.layout);
  const stagedArchive = pictures.some((p) => p.archive);
  const imported =
    stagedArchive ||
    artwork?.some(
      ({ id, role }) =>
        entry?.artworkSources?.[id] &&
        photos.views(role).some((p) => "id" in p && p.id === id),
    );
  const overview = screen === "Overview";
  const identify = screen === "Identify";
  const visibility = screen === "Visibility";
  const canReturn = Boolean(entry || album !== initial || code);
  const alert = useRef<HTMLParagraphElement>(null);
  function go(next: Screen) {
    setError("");
    setInvalid("");
    setCode(undefined);
    setPermission(false);
    setScreen(next);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    });
  }
  function change(patch: Partial<AlbumInput>) {
    const next = { ...album, ...patch };
    if (
      next.releaseId !== album.releaseId ||
      next.packaging !== album.packaging ||
      next.discs.length !== album.discs.length
    ) {
      auto.stop();
      if (next.releaseId !== album.releaseId)
        photos.setPictures((old) => old.filter((p) => !p.automatic));
      else if (
        auto.loading ||
        auto.items ||
        pictures.some((p) => p.automatic)
      ) {
        photos.setPictures((old) =>
          old.filter((p) => !p.automatic || p.key === "Booklet"),
        );
        auto.start(next);
      }
    } else if (next.layout?.panels !== album.layout?.panels) {
      // Keep accepted crops for unchanged faces when adding a fold.
      const valid = slots(next.packaging, next.discs.length, next.layout);
      photos.setPictures((old) =>
        old.filter(
          (p) => !p.automatic || p.key === "Booklet" || valid.includes(p.key),
        ),
      );
      if (auto.loading || auto.items) auto.start(next);
    }
    setAlbum((old) => ({ ...old, ...patch }));
    setError("");
    setInvalid("");
  }
  function leave() {
    if (busy) return;
    if (!dirty) {
      window.location.assign("/admin");
      return;
    }
    dialog.current?.showModal();
  }
  function showPreview() {
    setPreview({
      ...spineDetails(album),
      discNames: album.discs.map((d) => d.name),
      artwork: [...roles, "Booklet"].flatMap((role) =>
        photos.views(role).map((photo) => ({
          role,
          id: "id" in photo ? photo.id : photo.url,
          preview: photo.url,
        })),
      ),
    });
    dialog.current?.showModal();
  }
  function fail(message: string) {
    setError(message);
    requestAnimationFrame(() => alert.current?.focus());
  }

  async function save(action: Action, candidate = album) {
    if (busy || photos.processing) return;
    if (auto.loading) {
      setQueued(action);
      return;
    }
    const published =
      action === "publish" || (action === "save" && Boolean(entry?.published));
    if (
      published &&
      (stagedArchive || (!entry?.published && imported)) &&
      !permission
    ) {
      go("Visibility");
      return;
    }
    const parsed = albumInput.safeParse({ ...candidate, published });
    if (!parsed.success) {
      const problem = parsed.error.issues[0];
      const field = String(problem.path[0]);
      const next =
        field === "discs"
          ? "Tracklist"
          : [
                "acquired",
                "price",
                "shop",
                "notes",
                "condition",
                "rating",
                "review",
              ].includes(field)
            ? "Review & notes"
            : "Release details";
      go(next);
      setInvalid(field);
      fail(
        field === "artist" || field === "title"
          ? "Enter an artist and album title to save."
          : field === "discs"
            ? "Check disc " +
              (Number(problem.path[1]) + 1) +
              ", track " +
              (Number(problem.path[3]) + 1) +
              ". Enter a title and use minutes:seconds for durations."
            : field === "year" || field === "editionYear"
              ? "Enter a four-digit year or leave it blank."
              : `Check ${field} before saving.`,
      );
      return;
    }
    const available = slots(
      candidate.packaging,
      candidate.discs.length,
      candidate.layout,
    );
    const misplaced = pictures.find(
      (p) => p.key !== "Booklet" && !available.includes(p.key),
    );
    if (misplaced) {
      photos.select(misplaced.key);
      go("Artwork");
      fail(
        "Discard the " +
          misplaced.key +
          " photo or restore the previous packaging and disc count.",
      );
      return;
    }
    if (
      !hosted &&
      pictures.reduce((total, p) => total + p.file.size, 0) > 39 * 1024 * 1024
    ) {
      fail("Save fewer than 39 MB of pictures per batch.");
      return;
    }
    const payload = new FormData();
    payload.set("album", JSON.stringify(parsed.data));
    payload.set("intent", action);
    if (swapped) payload.set("swapSides", "yes");
    const deleted = new Set(removed);
    const pages = photos.views("Booklet");
    if (pageOrder.length || pictures.some((p) => p.key === "Booklet")) {
      for (const page of pages) {
        payload.append(
          "page",
          "id" in page ? page.id : `new:${pictures.indexOf(page)}`,
        );
        if (
          !("id" in page) &&
          photos.existing.some(
            (p) => p.role === "Booklet" && p.id === page.pageId,
          ) &&
          page.pageId
        )
          deleted.add(page.pageId);
      }
    }
    const ignored = new Set(dismissed);
    for (const p of photos.existing) {
      if (deleted.has(p.id))
        ignored.add(artworkKey(p.role, entry?.artworkSources?.[p.id]));
    }
    for (const p of pictures) ignored.delete(artworkKey(p.key, p.archive));
    for (const key of ignored) payload.append("dismissed", key);
    if (permission) payload.set("artworkPermission", "yes");
    if (entry) {
      payload.set("id", entry.id);
      payload.set("updated", entry.updated.toISOString());
    }
    for (const id of deleted) payload.append("remove", id);
    setBusy(true);
    setError("");
    try {
      for (const [i, { key, file, archive }] of pictures.entries()) {
        payload.append("source", JSON.stringify(archive ?? null));
        if (hosted) {
          setProgress(`Uploading ${i + 1} of ${pictures.length}…`);
          payload.append(`photo:${key}`, await uploadPhoto(file));
        } else payload.append(key, file);
      }
      setProgress("Saving…");
      const response = await fetch("/admin/save", {
        method: "POST",
        body: payload,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Save failed.");
      await recovery.finish();
      if (action === "next") session.record(result.id);
      window.location.replace(action === "next" ? "/admin?edit=new" : "/admin");
    } catch (e) {
      setBusy(false);
      fail(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "Save failed. Check your connection and retry.",
      );
    }
  }

  if (!recovery.ready)
    return (
      <main className={styles.shell}>
        <p role="status" className="label mt-10">
          Opening editor…
        </p>
      </main>
    );
  if (recovery.pending) {
    const backup = recovery.pending;
    const retired = backup.pictures.filter(
      (p) => p.key === "Spine" || p.key === "Pocket",
    );
    const conflict = backup.updated !== updated;
    return (
      <main className={styles.shell}>
        <div className={styles.identify}>
          <p className="label mb-4 text-focus">On this device</p>
          <h1 className="title">
            Resume <em>editing?</em>
          </h1>
          <p className="my-5 wrap-anywhere">
            {backup.album.title || "Untitled album"} ·{" "}
            {backup.album.artist || "Artist"} · {backup.pictures.length} new{" "}
            {backup.pictures.length === 1 ? "photo" : "photos"}
          </p>
          {retired.map((photo) => (
            <p key={photo.key} className="mb-5">
              The {photo.key} slot has been retired. This older scan will be
              left out when you resume.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(photo.source);
                  link.download = photo.source.name;
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
                }}
              >
                Download original
              </button>
            </p>
          ))}
          {conflict && (
            <p className="mb-5">
              This album was updated elsewhere. Recover your changes as a
              separate private copy. Previously saved artwork stays with the
              original.
            </p>
          )}
          <div className="flex flex-wrap gap-4">
            <Button
              onClick={() => {
                if (conflict) {
                  const copy = {
                    ...backup,
                    updated: undefined,
                    removed: [],
                    album: { ...backup.album, published: false },
                  };
                  void recovery
                    .copyAsNew(copy)
                    .then(() => window.location.replace("/admin?edit=new"))
                    .catch(() =>
                      fail(
                        "Couldn’t create a separate backup. Check for another unfinished album first.",
                      ),
                    );
                  return;
                }
                setSwapped(Boolean(entry && backup.swapped));
                setAlbum(backup.album);
                setFile(backup.scanFile);
                photos.restore(
                  backup.pictures.filter(
                    (p) => p.key !== "Spine" && p.key !== "Pocket",
                  ),
                  backup.removed,
                  backup.dismissed,
                  backup.pageOrder,
                );
                recovery.resume();
                go(
                  backup.album.artist || backup.album.title || entry
                    ? "Overview"
                    : "Identify",
                );
              }}
            >
              {conflict ? "Recover as new draft" : "Resume editing"}
            </Button>
            <Button
              variant="text"
              onClick={() => {
                if (window.confirm("Discard this browser backup?"))
                  void recovery.discard();
              }}
            >
              Discard backup
            </Button>
            <Button
              variant="text"
              onClick={() => window.location.assign("/admin")}
            >
              Catalog
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      </main>
    );
  }
  const status = busy
    ? progress
    : dirty
      ? "Unsaved"
      : entry?.published
        ? "Published"
        : entry
          ? "Private draft"
          : "New album";
  return (
    <main ref={main} tabIndex={-1} className={styles.shell}>
      {queued && (
        <div className="my-4 border border-rule p-4 text-sm">
          <p role="status">
            {auto.message || "Preparing artwork…"} Saving when ready.
          </p>
          <div className="flex flex-wrap gap-x-5">
            <Button variant="text" onClick={auto.stop}>
              Skip remaining & save
            </Button>
            <Button variant="text" onClick={() => setQueued(undefined)}>
              Keep editing
            </Button>
          </div>
        </div>
      )}
      <fieldset disabled={busy || Boolean(queued)} className="min-w-0">
        <header className={styles.header}>
          <Button
            variant="text"
            onClick={() =>
              overview || (identify && !canReturn) ? leave() : go("Overview")
            }
          >
            ← {overview || (identify && !canReturn) ? "Catalog" : "Overview"}
          </Button>
          <span aria-hidden="true" className="hidden sm:block label text-muted">
            VaultMM / Editor
          </span>
          <div className="text-right">
            <p className="label">
              <span className="text-signal">●</span> {status}
            </p>
            {recovery.status && (
              <p className="text-xs text-muted">{recovery.status}</p>
            )}
          </div>
        </header>
        {error && (
          <p tabIndex={-1} ref={alert} className="my-4 text-focus" role="alert">
            {error}
            {hosted && (
              <a
                className="ml-2 underline"
                href="/admin/login"
                target="_blank"
                rel="noreferrer"
              >
                Check sign-in ↗
              </a>
            )}
          </p>
        )}
        {identify ? (
          <div className="pb-10">
            {!entry && recent.length > 0 && (
              <div className={styles.recent}>
                <p className="text-sm" role="status">
                  <strong>{recent[0].title}</strong> saved privately.
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-focus">
                    {recent.length} saved this session
                  </summary>
                  {recent.map((c) => (
                    <p key={c.id} className="my-3 text-sm">
                      <a
                        className="underline"
                        href={`/admin?edit=${c.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {c.title} — {c.artist} ↗
                      </a>
                    </p>
                  ))}
                  <Button variant="text" onClick={session.end}>
                    Clear session list
                  </Button>
                </details>
              </div>
            )}
            <Identify
              album={album}
              copies={others}
              file={scanFile}
              setFile={setFile}
              code={code}
              quick={!entry}
              another={!entry && recent.length > 0}
              canChoosePackage={!entry && !pictures.length}
              apply={(next, quick, fill, otherEditions) => {
                setAlternatives(otherEditions);
                auto.stop();
                if (
                  next.releaseId !== album.releaseId ||
                  next.discs.length !== album.discs.length ||
                  next.packaging !== album.packaging
                ) {
                  photos.setPictures((old) => old.filter((p) => !p.automatic));
                  if (next.releaseId !== album.releaseId && album.releaseId)
                    photos.setDismissed([]);
                }
                if (next.packaging !== album.packaging)
                  next = { ...next, layout: undefined };
                else if (
                  next.discs.length !== album.discs.length &&
                  next.layout
                )
                  next = {
                    ...next,
                    layout: {
                      ...next.layout,
                      places: undefined,
                      inner: undefined,
                      booklet: undefined,
                    },
                  };
                setAlbum(next);
                go("Overview");
                if (fill) auto.start(next);
                if (quick) setQueued("next");
              }}
              manual={(patch) => {
                change(patch);
                go("Release details");
              }}
            />
          </div>
        ) : (
          <>
            <div className={styles.layout}>
              <Cover album={album} photos={photos} go={go} />
              <section className="min-w-0">
                {(overview || screen === "Release details" || visibility) && (
                  <Duplicates album={album} copies={others} />
                )}
                {!overview && (
                  <h2 className="section-head">
                    {visibility
                      ? album.published
                        ? stagedArchive
                          ? "Update public album"
                          : "Make private?"
                        : "Publish album?"
                      : screen}
                  </h2>
                )}
                {overview ? (
                  <Overview
                    album={album}
                    photos={photos}
                    go={go}
                    auto={auto}
                    addNext={() => save("next")}
                  />
                ) : screen === "Artwork" ? (
                  <>
                    {!photos.processing && (
                      <AutoArtwork
                        album={album}
                        photos={photos}
                        auto={auto}
                        bookletOpen={photos.selected === "Booklet"}
                      />
                    )}
                    {scanFile &&
                      !pictures.some((p) => p.source === scanFile) && (
                        <Button
                          variant="text"
                          className="mb-3"
                          onClick={() => {
                            photos.select("Back");
                            photos.start("Back", [scanFile]);
                          }}
                        >
                          Use barcode photo as back →
                        </Button>
                      )}
                    {!album.releaseId && (
                      <BackLookup
                        photos={photos}
                        identify={(digits, file) => {
                          go("Identify");
                          setCode(digits);
                          setFile(file);
                        }}
                      />
                    )}
                    <Photos
                      archive={
                        album.releaseId &&
                        !photos.session?.guide && (
                          <Archive
                            key={album.releaseId}
                            album={album}
                            alternatives={alternatives}
                            auto={auto}
                            release={album.releaseId}
                            saved={entry?.artworkSources}
                            roles={roles}
                            photos={photos}
                          />
                        )
                      }
                      title={album.title}
                      artist={album.artist}
                      onReview={() => go("Overview")}
                      allowGuide={!auto.loading}
                      release={album.releaseId}
                      saved={entry?.artworkSources}
                      roles={roles}
                      layout={album.layout}
                      packaging={album.packaging}
                      count={album.discs.length}
                      photos={photos}
                    />
                  </>
                ) : visibility ? (
                  <div>
                    {auto.loading && (
                      <AutoArtwork album={album} photos={photos} auto={auto} />
                    )}
                    {(!album.published || stagedArchive) && (
                      <>
                        <p>
                          Visitors will see the release details, artwork,
                          tracklist, review and rating. The price contributes to
                          public spending totals. The acquisition date informs
                          growth and recent albums. Shops and notes stay
                          private.
                        </p>
                        {imported && (
                          <label className="mt-5 flex items-start gap-3 text-sm">
                            <input
                              type="checkbox"
                              className="mt-1 size-5 shrink-0"
                              checked={permission}
                              onChange={(e) => setPermission(e.target.checked)}
                            />
                            I have permission to publish the imported artwork.
                          </label>
                        )}
                        <Button
                          className="mt-5"
                          disabled={auto.loading || (imported && !permission)}
                          onClick={() =>
                            save(album.published ? "save" : "publish")
                          }
                        >
                          {album.published
                            ? "Save public changes"
                            : "Publish album"}
                        </Button>
                      </>
                    )}
                    {album.published && (
                      <div className="mt-6">
                        <p>
                          Remove this album from public view and save your edits
                          privately.
                        </p>
                        <Button
                          className="mt-4"
                          onClick={() => save("unpublish")}
                        >
                          Make private
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <Sections
                    section={screen}
                    album={album}
                    change={change}
                    invalid={invalid}
                    find={() => go("Identify")}
                    photos={[
                      ...new Set([
                        ...pictures
                          .filter((p) => !p.automatic)
                          .map((p) => p.key),
                        ...photos.existing
                          .filter((p) => !removed.includes(p.id))
                          .map((p) => p.role),
                      ]),
                    ]}
                  />
                )}
              </section>
            </div>
            <footer className={styles.footer}>
              <Button
                variant="text"
                onClick={showPreview}
                disabled={photos.processing}
                aria-haspopup="dialog"
              >
                <svg
                  width="19"
                  height="19"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  viewBox="0 0 24 24"
                >
                  <path d="M2 12Q12-3 22 12 12 27 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>{" "}
                Preview
              </Button>
              {overview ? (
                <Button
                  className="grow sm:grow-0 sm:min-w-64"
                  onClick={() => save("save")}
                >
                  {busy
                    ? progress
                    : album.published
                      ? "Save changes"
                      : "Save draft"}
                </Button>
              ) : (
                <Button
                  className="grow sm:grow-0 sm:min-w-64"
                  onClick={() => go("Overview")}
                >
                  {visibility ? "Cancel" : "Done"}
                </Button>
              )}
            </footer>
          </>
        )}
      </fieldset>
      <dialog
        ref={dialog}
        aria-label={preview ? "Packaging preview" : "Unsaved changes"}
        className={
          preview
            ? "w-[min(96vw,85rem)] max-w-none max-h-[95svh] wrap-anywhere"
            : "w-[min(90vw,28rem)]"
        }
        onClose={(event) => {
          if (event.target === event.currentTarget) setPreview(undefined);
        }}
      >
        {preview ? (
          <Viewer
            copy={preview}
            rating={album.rating}
            closePreview={() => dialog.current?.close()}
          />
        ) : (
          <div className="bg-paper p-6">
            <h2 className="font-display text-3xl">Unsaved changes</h2>
            <p className="my-4">
              Discard your edits and the backup on this device?
            </p>
            <div className="flex flex-wrap gap-4">
              <Button onClick={() => dialog.current?.close()}>
                Keep editing
              </Button>
              <Button
                variant="text"
                onClick={async () => {
                  await recovery.finish();
                  window.location.assign("/admin");
                }}
              >
                Discard & leave
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </main>
  );
}
