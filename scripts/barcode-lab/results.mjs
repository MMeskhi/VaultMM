import { canonicalBarcode } from "../../src/catalog/barcode.mjs";
import { commonRelease } from "../../src/catalog/compare-releases.mjs";
import { artworkPicker } from "./artwork.mjs";

const get = (id) => document.getElementById(id);
const results = get("results");
const digits = get("digits");
const automatic = get("automatic");
const online = ["http:", "https:"].includes(location.protocol);
let current;

function element(tag, text, className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

function button(text, action, className, parent = results) {
  const node = element("button", text, className);
  node.type = "button";
  node.onclick = action;
  parent.append(node);
  return node;
}

function message(text) {
  const node = element("p", text);
  node.setAttribute("role", "status");
  results.replaceChildren(node);
}

function time(seconds) {
  if (seconds == null) return "—";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function summary(parent, release) {
  parent.replaceChildren(
    element("small", release.artist || "Various matches"),
    element("h2", release.title || "Shared details"),
  );
  for (const line of [
    [
      release.date || release.editionYear,
      release.packaging,
      release.markets.join(", "),
    ]
      .filter(Boolean)
      .join(" · "),
    release.year && `Original release · ${release.year}`,
    ...release.labels,
    release.barcode && `Barcode · ${release.barcode}`,
    release.note,
    release.genres.join(", "),
  ]) {
    if (line) parent.append(element("p", line, "note"));
  }
}

function details(parent, release) {
  if (!release.discs.length)
    parent.append(
      element("p", "Tracklists differ. Choose an edition to view its tracks."),
    );
  for (const [i, disc] of release.discs.entries()) {
    const total = disc.tracks.every((t) => t.seconds != null)
      ? time(disc.tracks.reduce((n, t) => n + t.seconds, 0))
      : "";
    parent.append(
      element(
        "h3",
        [
          `${disc.format || "Disc"} ${i + 1}`,
          disc.name,
          `${disc.tracks.length} tracks`,
          total,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    const tracks = element("ol", "");
    for (const [index, track] of disc.tracks.entries()) {
      const row = element("li", "");
      row.append(
        element("span", String(index + 1).padStart(2, "0")),
        element("div", track.title),
        element("span", time(track.seconds)),
      );
      tracks.append(row);
    }
    parent.append(tracks);
  }
  if (release.id) {
    const link = element("a", "View on MusicBrainz ↗");
    link.href = `https://musicbrainz.org/release/${release.id}`;
    link.target = "_blank";
    link.rel = "noreferrer";
    parent.append(link);
  }
}

export function resetLookup() {
  current?.abort();
  results.replaceChildren();
  results.hidden = true;
  digits.setCustomValidity("");
}

async function lookup(input) {
  resetLookup();
  const code = typeof input === "string" ? input : null;
  if (code) digits.value = code;
  const route = code ? `lookup/${code}` : "search";
  const query = code ? "" : `?${new URLSearchParams(input)}`;
  results.hidden = false;
  current = new AbortController();
  const { signal } = current;
  async function request(id) {
    const response = await fetch(
      `${location.pathname}/${route}${id ? `/${id}` : ""}${query}`,
      {
        headers: { "X-VaultMM": "barcode" },
        signal,
      },
    );
    if (!response.ok) throw new Error("Lookup failed");
    const data = await response.json();
    signal.throwIfAborted();
    return data;
  }
  function failed(retry) {
    if (signal.aborted) return;
    message(
      "Couldn’t load MusicBrainz details. Check the connection and try again.",
    );
    button("Retry", retry);
  }
  message("Searching MusicBrainz…");
  let search;
  try {
    search = await request();
  } catch {
    failed(() => lookup(input));
    return;
  }
  const { releases, truncated } = search;
  const choose = releases.length > 1 || truncated;
  // Keep each edition's artwork choices alive when switching back to the list.
  const views = new Map();
  const loaded = new Map();
  function show(selected) {
    const key = selected.length === 1 ? selected[0].id : "shared";
    results.replaceChildren();
    if (choose) button("← All editions", compare);
    if (views.has(key)) {
      results.append(views.get(key));
      results.scrollIntoView({ block: "start" });
      return;
    }
    const view = element("div", "");
    const info = element("div", "");
    const tracks = element("div", "");
    tracks.setAttribute("aria-live", "polite");
    view.append(info);
    if (selected.length === 1) {
      summary(info, selected[0]);
      view.append(artworkPicker(selected[0], signal));
    } else {
      view.append(
        element(
          "p",
          "Only details shared by every edition are shown. Missing or disputed lengths appear as —.",
          "note",
        ),
      );
    }
    view.append(tracks);
    views.set(key, view);
    results.append(view);
    if (choose || !code) results.scrollIntoView({ block: "start" });
    async function loadTracks() {
      try {
        for (const release of selected) {
          if (loaded.has(release.id)) continue;
          tracks.textContent =
            selected.length === 1
              ? "Loading tracklist…"
              : `Comparing editions · ${loaded.size} of ${selected.length} loaded`;
          const data = await request(release.id);
          loaded.set(release.id, data);
        }
        const data = selected.map((r) => loaded.get(r.id));
        const release = data.length === 1 ? data[0] : commonRelease(data);
        summary(info, release);
        tracks.replaceChildren();
        details(tracks, release);
      } catch {
        if (signal.aborted) return;
        tracks.replaceChildren(
          element(
            "p",
            "MusicBrainz couldn’t load the tracklist. Your other details are still available.",
          ),
        );
        button("Retry tracklist", loadTracks, "", tracks);
      }
    }
    loadTracks();
  }
  function compare() {
    results.replaceChildren(element("h2", `${releases.length} CD matches`));
    if (truncated)
      results.append(
        element("p", "Showing CD matches from the first 100 results."),
      );
    for (const r of releases) {
      const option = button(
        `${r.artist} — ${r.title} ↗`,
        () => show([r]),
        "edition",
      );
      for (const line of [
        [r.date, r.markets.join(", "), r.packaging].filter(Boolean).join(" · "),
        ...r.labels,
        r.note,
        r.discs.map((d) => `${d.format} · ${d.count} tracks`).join(" / "),
      ])
        if (line) option.append(element("span", line));
    }
    if (code && !truncated && releases.length <= 10)
      button("Show common details", () => show(releases));
  }
  if (!releases.length)
    message(
      truncated
        ? "No compatible CD in the first 100 results."
        : code
          ? "No matching CD found. Check the digits or try searching without a barcode."
          : "No matching CD found. Try just the catalog number, or remove a filter.",
    );
  else if (choose) compare();
  else show(releases);
}

export function scanned(codes) {
  if (!online || !codes.length) return;
  if (codes.length === 1) {
    digits.value = codes[0];
    if (automatic.checked) lookup(codes[0]);
  } else {
    results.hidden = false;
    message("Choose a barcode to look up.");
    for (const code of codes) button(code, () => lookup(code));
  }
}

if (online) {
  get("modes").hidden = false;
  const form = get("search");
  function mode(text) {
    form.hidden = !text;
    get("barcodeMode").hidden = text;
    get("byCode").setAttribute("aria-pressed", String(!text));
    get("byText").setAttribute("aria-pressed", String(text));
    get("preview").hidden = text || !get("scans").childElementCount;
    if (text) form.elements.namedItem("catalog").focus();
  }
  get("byCode").onclick = () => mode(false);
  get("byText").onclick = () => mode(true);
  form.onsubmit = (event) => {
    event.preventDefault();
    const values = Object.fromEntries(
      [...new FormData(form)]
        .map(([k, v]) => [k, v.trim()])
        .filter(([, v]) => v),
    );
    if (!Object.keys(values).some((k) => k !== "year")) {
      const field = form.elements.namedItem("catalog");
      field.setCustomValidity(
        "Add a catalog number, artist, album title or label.",
      );
      field.reportValidity();
      return;
    }
    lookup(values);
  };
  form.oninput = () => form.elements.namedItem("catalog").setCustomValidity("");
  get("online").hidden = get("manual").hidden = false;
  get("comparison").open = false;
  document.querySelector("h1").innerHTML = "Identify <em>album</em>";
  get("intro").textContent =
    "Scan a CD or search by its details. Try artwork for your copy without saving to your collection.";
  digits.oninput = () => {
    resetLookup();
    get("status").textContent = "";
  };
  automatic.onchange = () => {
    if (!automatic.checked && !results.querySelector(".artwork")) resetLookup();
  };
  get("manual").onsubmit = (event) => {
    event.preventDefault();
    const code = canonicalBarcode(digits.value);
    if (code) lookup(code);
    else {
      digits.setCustomValidity(
        "Check the 12 or 13 digits, including the last digit.",
      );
      digits.reportValidity();
    }
  };
}
