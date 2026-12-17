"use client";
import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useRef, useState } from "react";
import { type AlbumInput, packages, slots } from "@/catalog/album";
import type { Copy } from "@/components/player/model";
import { Viewer } from "@/components/player/viewer";
import { Button } from "@/components/ui/button";
import type { Entry } from "@/db/catalog";
import styles from "./editor.module.css";
import { Photos, usePhotos } from "./photos";
import { readTracks, Tracklist } from "./tracklist";
import { uploadPhoto } from "./upload-photo";

const discNumbers = Array.from({ length: 20 }, (_, i) => i + 1);
const fields = [
  ["artist", "Artist"],
  ["title", "Album title"],
  ["year", "Original year"],
  ["editionYear", "Edition year"],
  ["genres", "Genres"],
  ["country", "Country"],
  ["label", "Record label"],
  ["catalogNumber", "Catalog number"],
  ["barcode", "Barcode"],
  ["edition", "Edition notes"],
] as const;
const privateFields = [
  ["acquired", "Acquired"],
  ["price", "Purchase price"],
  ["shop", "Purchased from"],
  ["condition", "Condition"],
] as const;
const control =
  "mt-2 block w-full border border-rule bg-white/50 px-3 py-2.5 text-base font-normal";
const steps = ["Release", "Photos", "Tracks", "Notes"];
const heading = "mt-10 mb-5 border-t border-rule pt-6 font-display text-3xl";
const grid = "grid gap-5 sm:grid-cols-2 text-sm font-medium";

export function Editor({ entry, hosted }: { entry?: Entry; hosted: boolean }) {
  const [packaging, setPackaging] = useState<AlbumInput["packaging"]>(
    entry?.packaging ?? "Jewel case",
  );
  const [count, setCount] = useState(entry?.discs.length ?? 1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const roles = slots(packaging, count);
  const photos = usePhotos(entry?.artwork);
  const [artist, setArtist] = useState(entry?.artist ?? "");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [step, setStep] = useState(0);
  const nav = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Copy>();
  const front = photos.views("Front")[0]?.url;
  function go(index: number) {
    setStep(index);
    requestAnimationFrame(() =>
      nav.current?.scrollIntoView({ block: "nearest" }),
    );
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || photos.processing) return;
    const invalid = event.currentTarget.querySelector<HTMLElement>(
      ":invalid:not(fieldset)",
    );
    if (invalid) {
      go(Number(invalid.closest("[data-step]")?.getAttribute("data-step")));
      requestAnimationFrame(() => {
        invalid.focus();
        if (invalid instanceof HTMLInputElement) invalid.reportValidity();
      });
      return;
    }
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "");
    const album = {
      ...Object.fromEntries(
        [...fields, ...privateFields].map(([key]) => [key, value(key)]),
      ),
      packaging,
      review: value("review"),
      rating: value("rating"),
      notes: value("notes"),
      published: value("published") === "on",
      discs: Array.from({ length: count }, (_, i) => ({
        name: value(`name-${i}`),
        format: value(`format-${i}`),
        tracks: readTracks(data, i + 1),
      })),
    };
    const payload = new FormData();
    payload.set("album", JSON.stringify(album));
    if (entry) {
      payload.set("id", entry.id);
      payload.set("updated", entry.updated.toISOString());
    }
    const { pictures, removed } = photos;
    for (const id of removed) payload.append("remove", id);
    if (pictures.some((p) => p.key !== "Booklet" && !roles.includes(p.key))) {
      go(1);
      setError(
        "Discard photos that don’t match this packaging or restore the previous packaging and disc count.",
      );
      return;
    }
    const size = pictures.reduce((total, p) => total + p.file.size, 0);
    if (!hosted && size > 39 * 1024 * 1024) {
      setError("Save fewer than 39 MB of pictures per batch.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      for (const [i, { key, file }] of pictures.entries()) {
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
      if (!response.ok) {
        setError(result.error);
        return;
      }
      window.location.assign("/admin");
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "Save failed. Check the connection and retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  function releaseFields(start: number, end?: number) {
    return (
      <div className={grid}>
        {fields.slice(start, end).map(([key, label]) => (
          <label key={key}>
            {label}
            {(key === "artist" || key === "title") && (
              <span className="text-focus"> *</span>
            )}
            <input
              className={control}
              required={key === "title" || key === "artist"}
              name={key}
              onChange={
                key === "artist"
                  ? (e) => setArtist(e.target.value)
                  : key === "title"
                    ? (e) => setTitle(e.target.value)
                    : undefined
              }
              inputMode={
                key === "year" || key === "editionYear" || key === "barcode"
                  ? "numeric"
                  : undefined
              }
              pattern={
                key === "year" || key === "editionYear" ? "[0-9]{4}" : undefined
              }
              defaultValue={entry?.[key]}
              maxLength={300}
            />
          </label>
        ))}
      </div>
    );
  }
  return (
    <form onSubmit={save} noValidate>
      <fieldset disabled={busy} className="min-w-0">
        <div className="my-7 flex items-center justify-between">
          <h1 className="title">{entry ? "Edit album" : "New album"}</h1>
          <Link className="text-sm underline" href="/admin">
            Cancel
          </Link>
        </div>
        <div className="grid items-start gap-6 md:grid-cols-[34%_1fr] md:gap-12">
          <aside className="flex items-center gap-5 md:sticky md:top-8 md:block">
            <button
              type="button"
              aria-label="Edit front cover"
              className={styles.stage}
              onClick={() => {
                photos.select("Front");
                photos.setError("");
                go(1);
              }}
            >
              <span className={styles.disc} />
              <span className={styles.sleeve}>
                {front ? (
                  <Image
                    unoptimized
                    src={front}
                    width={400}
                    height={400}
                    alt="Front cover"
                    className="size-full object-cover"
                  />
                ) : (
                  <span className={styles.print}>
                    <span>VAULT / MM</span>
                    <span>CD — 01</span>
                  </span>
                )}
              </span>
            </button>
            <div className="min-w-0 md:mt-6">
              <p className="label mb-2 text-focus">
                {packaging} · {count} {count === 1 ? "disc" : "discs"}
              </p>
              <p className="font-display text-2xl leading-tight wrap-anywhere md:text-4xl">
                {title || "Untitled album"}
              </p>
              <p className="text-sm text-muted wrap-anywhere">
                {artist || "Artist"}
              </p>
              <Button
                variant="text"
                aria-haspopup="dialog"
                disabled={photos.processing}
                onClick={(e) => {
                  const fields = e.currentTarget.form?.elements;
                  setPreview({
                    packaging,
                    artist: artist || "Artist",
                    title: title || "Untitled album",
                    discNames: Array.from({ length: count }, (_, i) => {
                      const name = fields?.namedItem(`name-${i}`);
                      return name instanceof HTMLInputElement ? name.value : "";
                    }),
                    artwork: [...roles, "Booklet"].flatMap((role) =>
                      photos.views(role).map((photo) => ({
                        role,
                        id: "id" in photo ? photo.id : photo.url,
                        preview: photo.url,
                      })),
                    ),
                  });
                  dialog.current?.showModal();
                }}
              >
                Preview in 3D ↗
              </Button>
              <dialog
                ref={dialog}
                aria-label="Packaging preview"
                className="w-[min(96vw,85rem)] max-w-none max-h-[95svh] wrap-anywhere"
                onClose={(event) => {
                  // Closing the nested artwork reader keeps the 3D scene alive.
                  if (event.target === event.currentTarget)
                    setPreview(undefined);
                }}
              >
                {preview && (
                  <Viewer
                    copy={preview}
                    closePreview={() => dialog.current?.close()}
                  />
                )}
              </dialog>
            </div>
          </aside>
          <div className="min-w-0">
            <div
              ref={nav}
              className="mb-7 grid scroll-mt-4 grid-cols-4 border-b border-rule"
            >
              {steps.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  aria-current={step === i ? "step" : undefined}
                  className="border-b-2 border-transparent pb-3 text-left text-sm hover:text-focus aria-current:border-signal aria-current:text-focus"
                  onClick={() => go(i)}
                >
                  <span className="label mb-1 block">0{i + 1}</span>
                  {name}
                </button>
              ))}
            </div>
            <section data-step="0" hidden={step !== 0}>
              <h2 className="mb-4 font-display text-3xl">On the sleeve</h2>
              {releaseFields(0, 4)}
              <div className="mt-5">
                <div className={grid}>
                  <label>
                    Packaging
                    <select
                      className={control}
                      value={packaging}
                      onChange={(e) =>
                        setPackaging(e.target.value as AlbumInput["packaging"])
                      }
                    >
                      {packages.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Number of discs
                    <select
                      className={control}
                      value={count}
                      onChange={(e) => setCount(Number(e.target.value))}
                    >
                      {discNumbers.map((number) => (
                        <option key={number}>{number}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              <details className="mt-5 border-y border-rule py-4">
                <summary className="cursor-pointer text-sm font-medium">
                  More details · Genre, label, barcode & edition
                </summary>
                <div className="mt-4"> {releaseFields(4)}</div>
              </details>
            </section>
            <section data-step="1" hidden={step !== 1}>
              {step === 1 && (
                <Photos
                  roles={roles}
                  photos={photos}
                  packaging={packaging}
                  count={count}
                />
              )}
            </section>
            <section data-step="2" hidden={step !== 2}>
              <h2 className="font-display text-3xl">Tracklist</h2>
              {discNumbers.slice(0, count).map((number) => {
                const i = number - 1;
                const disc = entry?.discs[i];
                return (
                  <fieldset key={number} className="mt-5 grid gap-3">
                    <legend className="label mb-2">Disc {i + 1}</legend>
                    <div className="flex gap-3">
                      <select
                        aria-label={`Disc ${i + 1} format`}
                        className="border border-rule p-2"
                        name={`format-${i}`}
                        defaultValue={disc?.format}
                      >
                        <option>CD</option>
                        <option>CD-R</option>
                      </select>
                      <input
                        className="min-w-0 flex-1 border border-rule p-2"
                        name={`name-${i}`}
                        placeholder="Disc title (optional)"
                        aria-label={`Disc ${i + 1} title`}
                        defaultValue={disc?.name}
                      />
                    </div>
                    <Tracklist disc={number} tracks={disc?.tracks} />
                  </fieldset>
                );
              })}
            </section>
            <section data-step="3" hidden={step !== 3}>
              <h2 className="mb-4 font-display text-3xl">Public review</h2>
              <label>
                Rating
                <select
                  className={control}
                  name="rating"
                  defaultValue={entry?.rating}
                >
                  <option value="">Unrated</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </label>
              <textarea
                className={control}
                name="review"
                aria-label="Review"
                placeholder="Review or story"
                maxLength={10000}
                rows={4}
                defaultValue={entry?.review}
              />
              <h2 className={heading}>Private details</h2>
              <div className={grid}>
                {privateFields.map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      className={control}
                      name={key}
                      type={key === "acquired" ? "date" : "text"}
                      defaultValue={entry?.[key]}
                    />
                  </label>
                ))}
              </div>
              <textarea
                className={control}
                aria-label="Private notes"
                name="notes"
                maxLength={10000}
                rows={3}
                placeholder="Private notes"
                defaultValue={entry?.notes}
              />
            </section>
            <div className="mt-6 flex items-center justify-between">
              <Button
                variant="text"
                disabled={!step}
                onClick={() => go(step - 1)}
              >
                ← Back
              </Button>
              {step < 3 && (
                <Button onClick={() => go(step + 1)}>
                  Next · {steps[step + 1]} →
                </Button>
              )}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-rule pt-5 text-sm">
              <label className="mr-auto">
                <input
                  type="checkbox"
                  name="published"
                  defaultChecked={entry?.published}
                />{" "}
                Publish on /music
              </label>

              <Button type="submit" disabled={busy || photos.processing}>
                {busy ? progress : "Save album"}
              </Button>
            </div>
            {error && (
              <p role="alert" className="mt-4 text-focus">
                {error}
                {hosted && (
                  <a
                    href="/admin/login"
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 underline"
                  >
                    Check sign-in in a new tab
                  </a>
                )}
              </p>
            )}
          </div>
        </div>
      </fieldset>
    </form>
  );
}
