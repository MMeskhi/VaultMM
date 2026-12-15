"use client";
import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { type AlbumInput, packages, parseTracks, slots } from "@/catalog/album";
import { Button } from "@/components/ui/button";
import type { Entry } from "@/db/catalog";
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
  const existing = entry?.artwork ?? [];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
        tracks: parseTracks(value(`tracks-${i}`)),
      })),
    };
    const payload = new FormData();
    payload.set("album", JSON.stringify(album));
    if (entry) {
      payload.set("id", entry.id);
      payload.set("updated", entry.updated.toISOString());
    }
    let size = 0;
    const pictures: { key: string; file: File }[] = [];
    for (const [key, file] of data) {
      if (key === "remove") payload.append(key, file);
      if (file instanceof File && file.size) {
        size += file.size;
        if (file.size > 12 * 1024 * 1024) {
          setError("Use photos up to 12 MB each.");
          return;
        }
        pictures.push({ key, file });
      }
    }
    if (pictures.length > 40) {
      setError("Save up to 40 photos at a time.");
      return;
    }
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

  return (
    <form onSubmit={save}>
      <p className="label mt-10 mb-4">
        Music / {entry?.published ? "Published" : "Draft"}
      </p>
      <h1 className="title">{entry ? "Edit album" : "New album"}</h1>
      <h2 className={heading}>Release</h2>
      <div className={grid}>
        {fields.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              className={control}
              required={key === "title" || key === "artist"}
              name={key}
              defaultValue={entry?.[key]}
              maxLength={300}
            />
          </label>
        ))}
      </div>
      <h2 className={heading}>Packaging & discs</h2>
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
      <p className="mt-6 text-sm text-muted">
        One track per line. Add a duration at the end if known, e.g. Bloodhail
        5:40.
      </p>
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
            <textarea
              className={control}
              name={`tracks-${i}`}
              aria-label={`Disc ${i + 1} tracks`}
              rows={4}
              placeholder="Tracklist"
              defaultValue={disc?.tracks
                .map((t) => [t.title, t.duration].filter(Boolean).join(" "))
                .join("\n")}
            />
          </fieldset>
        );
      })}
      <h2 className={heading}>Artwork</h2>
      <p className="mb-5 text-sm text-muted">
        JPEG, PNG or WebP up to 12 MB each. Pick a new image to replace a view.
        Booklet pages are appended in order.
      </p>
      <div className={grid}>
        {[
          ...new Set([...roles, "Booklet", ...existing.map((p) => p.role)]),
        ].map((role) => (
          <fieldset key={role} className="min-w-0 border border-rule p-4">
            <legend className="label px-2">{role}</legend>
            <div className="flex flex-wrap gap-3">
              {existing
                .filter((p) => p.role === role)
                .map((photo) => (
                  <label key={photo.id} className="mb-2">
                    <Image
                      unoptimized
                      src={`/artwork/${photo.id}?preview`}
                      alt={role}
                      width={100}
                      height={100}
                      className="mb-1 size-24 object-contain"
                    />
                    <input type="checkbox" name="remove" value={photo.id} />{" "}
                    Remove
                  </label>
                ))}
            </div>
            {(roles.includes(role) || role === "Booklet") && (
              <input
                type="file"
                name={role}
                aria-label={role}
                multiple={role === "Booklet"}
                accept="image/jpeg,image/png,image/webp"
                className="w-full text-xs file:mr-3 file:cursor-pointer file:bg-ink file:px-3 file:py-2 file:text-paper"
              />
            )}
          </fieldset>
        ))}
      </div>
      <h2 className={heading}>Public review</h2>
      <label>
        Rating
        <select className={control} name="rating" defaultValue={entry?.rating}>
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
        rows={3}
        placeholder="Private notes"
        defaultValue={entry?.notes}
      />
      <div className="mt-8 flex flex-wrap items-center gap-5 border-t border-rule pt-6">
        <label className="mr-auto">
          <input
            type="checkbox"
            name="published"
            defaultChecked={entry?.published}
          />{" "}
          Publish on /music
        </label>
        <Link href="/admin">Cancel</Link>
        <Button type="submit" disabled={busy}>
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
    </form>
  );
}
