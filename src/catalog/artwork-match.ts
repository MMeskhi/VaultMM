export type Art = { id: string; types: string[]; comment: string };
export type Match = { role: string; art: Art; review?: string };
const has = (a: Art, type: string) => a.types.includes(type);
const excluded = (a: Art) =>
  a.types.some((t) =>
    ["Matrix/Runout", "Obi", "Watermark", "Raw/Unedited"].includes(t),
  );
const pageNumber = (a: Art) =>
  Number(
    a.comment
      .trim()
      .match(/^(?:(?:booklet|pages?|p\.?)\s*)?(\d+)(?:\s*[-–]\s*\d+)?$/i)?.[1],
  );

export function matchArtwork(items: Art[], roles: string[]) {
  const scans = items.filter((a) => Array.isArray(a.types) && !excluded(a));
  const matches: Match[] = [];
  const used = new Set<string>();
  function put(role: string, art: Art, review?: string) {
    if (
      !roles.includes(role) ||
      used.has(art.id) ||
      matches.some((m) => m.role === role)
    )
      return;
    used.add(art.id);
    matches.push({ role, art, review });
  }
  for (const role of ["Front", "Back"]) {
    const covers = scans.filter(
      (a) =>
        has(a, role) &&
        !has(a, role === "Front" ? "Back" : "Front") &&
        !has(a, "Medium"),
    );
    const rank = (a: Art) =>
      (a.types.length === 1 ? 0 : 1) +
      (/sticker|shrink|spine|obi/i.test(`${a.comment} ${a.types.join(" ")}`)
        ? 2
        : 0);
    covers.sort((a, b) => rank(a) - rank(b));
    const first = covers[0];
    if (first)
      put(
        role,
        first,
        rank(first)
          ? "Check crop"
          : covers[1] && rank(first) === rank(covers[1])
            ? "Check version"
            : undefined,
      );
  }
  const discs = roles.filter((r) => r.startsWith("Disc "));
  const media = scans.filter(
    (a) =>
      has(a, "Medium") &&
      !/matrix|runout|underside|data side|dvd|vinyl/i.test(a.comment),
  );
  for (const role of discs) {
    const numbered = media.filter(
      (a) =>
        Number(
          a.comment.trim().match(/^(?:cd|disc|disk|medium)?\s*#?(\d+)\b/i)?.[1],
        ) === Number(role.slice(5)),
    );
    if (numbered.length === 1) put(role, numbered[0]);
    else if (
      discs.length === 1 &&
      media.length === 1 &&
      !/\b(?:cd|disc|disk)\s*[2-9]/i.test(media[0].comment)
    )
      put(role, media[0]);
  }
  for (const [type, role] of [
    ["Tray", "Tray"],
    ["Liner", "Inside cover"],
    ["Insert", "Insert"],
  ]) {
    const choices = scans.filter((a) => a.types.length === 1 && has(a, type));
    if (choices.length === 1) put(role, choices[0], "Check placement");
  }
  const panels = scans.filter(
    (a) =>
      !used.has(a.id) &&
      !a.types.some((t) =>
        ["Front", "Back", "Booklet", "Medium", "Spine", "Sticker"].includes(t),
      ) &&
      (has(a, "Panel") ||
        /\b(inside|inner|interior|gatefold)\b/i.test(a.comment)),
  );
  const sides = ["Inside left", "Inside right"];
  for (const [word, role] of [
    ["left", sides[0]],
    ["right", sides[1]],
    ["cent(?:er|re)|middle", "Center panel"],
  ]) {
    const options = panels.filter(
      (a) =>
        new RegExp(`\\b(${word})\\b`, "i").test(a.comment) &&
        !/left.*right|right.*left/i.test(a.comment),
    );
    if (options.length === 1) put(role, options[0], "Check placement");
  }
  const remaining = panels.filter((a) => !used.has(a.id));
  const pair =
    sides.every(
      (role) => roles.includes(role) && !matches.some((m) => m.role === role),
    ) &&
    remaining.length === 2 &&
    (!roles.includes("Center panel") ||
      matches.some((m) => m.role === "Center panel")) &&
    remaining.every(
      (a) =>
        !/\b(left|right|middle|cent(?:er|re)|outside|rear|outer)\b/i.test(
          a.comment,
        ),
    )
      ? remaining
      : [];
  const pages = scans.filter((a) => has(a, "Booklet") && !used.has(a.id));
  const numbers = pages.map(pageNumber);
  const numbered =
    numbers.every(Number.isFinite) && new Set(numbers).size === pages.length;
  if (numbered) pages.sort((a, b) => pageNumber(a) - pageNumber(b));
  return { matches, pair, pages, numbered };
}

export type Sample = { width: number; height: number; data: Uint8ClampedArray };
// Compare the two possible seams. Ignore the top/bottom border and reject
// flat, unrelated or ambiguous edges. Return the index of the left panel.
export function leftPanel(a: Sample, b: Sample) {
  function seam(left: Sample, right: Sample) {
    let sum = 0,
      variation = 0;
    const n = left.width;
    const x = left.data,
      y = right.data;
    for (let row = 4; row < n - 4; row++) {
      for (let c = 0; c < 3; c++) {
        const i = ((row + 1) * n - 1) * 4 + c,
          j = row * n * 4 + c;
        sum += Math.abs(x[i] - y[j]);
        variation += Math.abs(x[i] - x[(5 * n - 1) * 4 + c]);
      }
    }
    const total = (n - 8) * 3;
    return variation / total < 7 ? Infinity : sum / total;
  }
  const ab = seam(a, b),
    ba = seam(b, a);
  if (
    Math.min(ab, ba) > 32 ||
    Math.abs(ab - ba) < 10 ||
    Math.min(ab, ba) > Math.max(ab, ba) * 0.68
  )
    return;
  return ab < ba ? 0 : 1;
}

// Infer a centered disc's diameter from the change from the scanner bed
// to the printed rim along radial samples. Never zoom deeply into the label.
export function rimZoom({ data, width: n }: Sample) {
  const radii: number[] = [];
  for (let k = 0; k < 32; k++) {
    const angle = (k * Math.PI) / 16;
    const at = (r: number) =>
      4 *
      (Math.floor(n / 2 + r * Math.cos(angle)) +
        n * Math.floor(n / 2 + r * Math.sin(angle)));
    for (let r = Math.floor(n / 2) - 2; r >= n * 0.42; r--) {
      const i = at(r),
        j = at(r + 1);
      if (
        Math.abs(data[i] - data[j]) +
          Math.abs(data[i + 1] - data[j + 1]) +
          Math.abs(data[i + 2] - data[j + 2]) >
        75
      ) {
        radii.push(r + 1);
        break;
      }
    }
  }
  if (radii.length < 24) return 1;
  radii.sort((a, b) => a - b);
  const radius = radii[Math.floor(radii.length / 2)];
  if (radii.filter((r) => Math.abs(r - radius) <= 1).length < 22) return 1;
  return Math.min(1.1, n / (2 * radius));
}

// Estimate the useful views before downloading any pixels. A tagged scan
// still needs a crop check. Booklets never count towards model coverage.
export function artworkCoverage(items: Art[], roles: string[]) {
  const { matches, pair } = matchArtwork(items, roles);
  const found = new Set(matches.map((m) => m.role));
  if (pair.length === 2) {
    found.add("Inside left");
    found.add("Inside right");
  }
  const discs = roles.filter((r) => r.startsWith("Disc "));
  const inside = roles.filter(
    (r) => !discs.includes(r) && r !== "Front" && r !== "Back",
  );
  const groups = [
    { label: "Front", roles: ["Front"] },
    { label: "Back", roles: ["Back"] },
    { label: "Disc", roles: discs },
    { label: "Inside", roles: inside },
  ].map((group) => ({
    label: group.label,
    total: group.roles.length,
    count: group.roles.filter((r) => found.has(r)).length,
  }));
  return {
    groups,
    complete: roles.every((r) => found.has(r)),
    cover: matches.find((m) => m.role === "Front")?.art.id,
    booklet: items.filter((a) => a.types?.includes("Booklet")).length,
  };
}
