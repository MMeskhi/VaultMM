// Round the shared edge once so even an odd-width scan loses no pixels.
export function splitBounds(width: number, percent: number) {
  if (width < 2) throw Error("This scan is too narrow to split.");
  const edge = Math.min(
    width - 1,
    Math.max(1, Math.round((width * percent) / 100)),
  );
  return [
    { x: 0, width: edge },
    { x: edge, width: width - edge },
  ] as const;
}

// A cover stands alone. Interior spreads start on even page numbers.
export function pageRange(index: number, count: number, spread: boolean) {
  const start = spread && index > 0 && index % 2 === 0 ? index - 1 : index;
  const end = spread && start > 0 && start + 1 < count ? start + 1 : start;
  return { start, end };
}

// A leaf has the same front and back in either direction. Only the
// rotation reverses. The two stationary scans stay underneath until it lands.
export function turningLeaf(
  from: number,
  to: number,
  count: number,
  spread: boolean,
) {
  const earlier = pageRange(Math.min(from, to), count, spread);
  const later = pageRange(Math.max(from, to), count, spread);
  const underneath: number[] = [];
  if (!spread) underneath.push(later.start);
  else {
    if (earlier.start !== earlier.end) underneath.push(earlier.start);
    if (later.start !== later.end) underneath.push(later.end);
  }
  return { front: earlier.end, back: spread ? later.start : null, underneath };
}

// Assemble the two sides of the removable insert without duplicating files.
export function bookletPages<T extends { role: string }>(
  artwork: T[],
  jewelInsert = false,
) {
  const pages = artwork.filter((p) => p.role === "Booklet");
  if (!jewelInsert) return pages;
  const inside = artwork.find((p) => p.role === "Inside cover");
  if (inside) pages.push(inside);
  const front = artwork.find((p) => p.role === "Front");
  if (pages.length && front) pages.unshift(front);
  return pages;
}

// The editor sends saved photo IDs and new upload offsets. Only an exact
// permutation of this album's remaining pages may change their positions.
export function bookletPositions(
  order: string[],
  existing: { id: string; role: string; position: number }[],
  uploads: { role: string }[],
  last: number,
) {
  const pages = new Map<string, number>();
  for (const photo of existing)
    if (photo.role === "Booklet") pages.set(photo.id, photo.position);
  uploads.forEach(({ role }, i) => {
    if (role === "Booklet") pages.set(`new:${i}`, last + i + 1);
  });
  if (
    pages.size !== order.length ||
    new Set(order).size !== order.length ||
    order.some((id) => !pages.has(id))
  )
    return null;
  const positions = [...pages.values()].sort((a, b) => a - b);
  return new Map(order.map((id, i) => [id, positions[i]]));
}
