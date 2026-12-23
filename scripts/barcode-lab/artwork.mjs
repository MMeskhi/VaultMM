import { packages } from "../../src/catalog/album.ts";
import { slots } from "../../src/catalog/packaging.ts";
import { cropDialog } from "./crop-dialog.mjs";

export function suggestedRole(types, roles) {
  const mapping = { Medium: "Disc 1", Tray: "Tray" };
  for (const type of types) {
    const role = mapping[type] ?? type;
    if (roles.includes(role)) return role;
  }
  return "";
}

function action(label, onClick, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.onclick = onClick;
  return button;
}

export function artworkPicker(release, signal) {
  const base = `${location.pathname}/art/${release.id}`;
  const panel = document.createElement("div");
  panel.className = "artwork";
  panel.innerHTML = `
    <div class="layout">
      <label>Packaging<select></select></label>
      <p class="note">Check the packaging before cropping. Choices last until the next search or reload.</p>
    </div>
    <div class="actions">
      <button type="button" class="browse" aria-expanded="false">Browse artwork</button>
      <button type="button" class="own">Add my photo</button>
    </div>
    <input hidden type="file" accept="image/*">
    <div class="selection"></div>
    <div class="archive" hidden>
      <p class="note">Cover Art Archive · Check each scan against your copy. Images belong to their respective rights holders.</p>
      <p class="progress" role="status"></p>
      <div class="gallery"></div>
    </div>`;
  const find = (selector) => panel.querySelector(selector);
  const browse = find(".browse");
  const archive = find(".archive");
  const gallery = find(".gallery");
  const progress = find(".progress");
  const selection = find(".selection");
  const packaging = find("select");
  const file = find("input");
  const count = release.discs.length;
  const staged = [];
  const urls = new Set();
  const choices = new Map();
  let loaded = false;
  let loading = false;
  for (const name of packages) packaging.add(new Option(name, name));
  const match = packages.find(
    (name) => name.toLowerCase() === release.packaging.toLowerCase(),
  );
  if (match) packaging.value = match;
  else if (release.packaging === "Cardboard/Paper Sleeve")
    packaging.value = "Cardboard sleeve";
  else if (release.packaging === "Gatefold Cover")
    packaging.value = "Digisleeve";
  else if (count === 2) packaging.value = "Double jewel case";

  function objectURL(blob) {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return url;
  }
  function releaseURL(url) {
    if (urls.delete(url)) URL.revokeObjectURL(url);
  }
  signal.addEventListener(
    "abort",
    () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    },
    { once: true },
  );

  function render() {
    packaging.disabled = staged.length > 0;
    find(".layout .note").textContent = staged.length
      ? "Remove all selections to change packaging. A new search or reload clears these choices."
      : "Check the packaging before cropping. Choices last until the next search or reload.";
    selection.replaceChildren();
    for (const [source, button] of choices) {
      const used = staged.some((item) => item.source === source);
      button.classList.toggle("picked", used);
      button.querySelector("span").textContent =
        (used ? "✓ " : "") + source.name;
    }
    if (!staged.length) return;
    const heading = document.createElement("h3");
    heading.textContent = `Selected artwork · ${staged.length}`;
    const grid = document.createElement("div");
    grid.className = "gallery";
    let page = 0;
    for (const item of staged) {
      const cell = document.createElement("div");
      const name = item.role === "Booklet" ? `Booklet ${++page}` : item.role;
      const edit = action(name, () => editImage(item.source, item));
      const img = new Image();
      img.src = item.preview;
      img.alt = "Adjust crop · ";
      edit.prepend(img);
      const remove = action(
        "Remove",
        () => {
          staged.splice(staged.indexOf(item), 1);
          dispose(item);
          render();
        },
        "remove",
      );
      remove.setAttribute("aria-label", `Remove ${name}`);
      cell.append(edit, remove);
      grid.append(cell);
    }
    selection.append(heading, grid);
  }
  function dispose(item) {
    releaseURL(item.preview);
    if (!staged.some((s) => s.source === item.source))
      releaseURL(item.source.url);
  }
  function editImage(source, previous) {
    const roles = [...slots(packaging.value, count), "Booklet"];
    cropDialog({
      source,
      previous,
      roles,
      packaging: packaging.value,
      count,
      signal,
      suggestion: suggestedRole(source.types, roles),
      occupied: (role) =>
        role !== "Booklet" &&
        staged.find((s) => s !== previous && s.role === role),
      save(role, crop, blob) {
        const item = { source, role, crop, preview: objectURL(blob) };
        const replaced =
          role !== "Booklet" &&
          staged.find((s) => s.role === role && s !== previous);
        if (previous) staged.splice(staged.indexOf(previous), 1, item);
        else staged.push(item);
        if (replaced) {
          staged.splice(staged.indexOf(replaced), 1);
          dispose(replaced);
        }
        if (previous) dispose(previous);
        render();
      },
      close() {
        if (!staged.some((s) => s.source === source)) releaseURL(source.url);
      },
    });
  }
  find(".own").onclick = () => file.click();
  file.onchange = () => {
    const chosen = file.files[0];
    file.value = "";
    if (!chosen) return;
    editImage({ url: objectURL(chosen), name: "My photo", types: [] });
  };

  async function load() {
    if (loaded || loading) return;
    loading = true;
    progress.textContent = "Checking this edition for scans…";
    try {
      const response = await fetch(base, { signal });
      if (!response.ok) throw new Error("Missing archive");
      const images = await response.json();
      signal.throwIfAborted();
      progress.textContent = images.length
        ? `${images.length} images · Choose one to preview and assign.`
        : "No scans for this edition. You can still add your own photos.";
      let booklet = 0;
      for (const image of images) {
        const { types, comment, id } = image;
        const name =
          types.length === 1 && types[0] === "Booklet"
            ? `Booklet ${++booklet}`
            : types.join(" / ") || "Other";
        const source = { types, name, comment, url: `${base}/${id}/full` };
        const button = action("", () => editImage(source));
        const thumb = new Image();
        thumb.loading = "lazy";
        thumb.alt = "Open original";
        thumb.onerror = () => {
          thumb.hidden = true;
          button.prepend("Preview unavailable · ");
        };
        thumb.src = `${base}/${id}/thumb`;
        const caption = document.createElement("span");
        button.append(thumb, caption);
        choices.set(source, button);
        gallery.append(button);
      }
      loaded = true;
      render();
    } catch {
      if (!signal.aborted) {
        progress.textContent =
          "The archive is unavailable. Your selections are intact. ";
        progress.append(action("Retry artwork", load));
      }
    } finally {
      loading = false;
    }
  }
  browse.onclick = () => {
    archive.hidden = !archive.hidden;
    browse.setAttribute("aria-expanded", String(!archive.hidden));
    browse.textContent = archive.hidden ? "Browse artwork" : "Hide artwork";
    if (!archive.hidden) load();
  };
  return panel;
}
