import { type Group, groups } from "./groups";

type Copy = {
  id: string;
  artist: string;
  title: string;
  cover: string | null;
  year: string;
  releaseYear: string;
  genres: string;
  rating: string;
  acquired: string;
  price: string;
};

const symbols: Record<string, string> = {
  "₾": "GEL",
  $: "USD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
};
const currencies = new Set<string>(Intl.supportedValuesOf("currency"));

// The editor accepts free text. Never infer a number from a note or a range.
export function purchasePrice(value: string) {
  const match =
    /^([a-z]{3}|[₾$€£¥])?\s*(\d{1,10})(?:[.,](\d{1,2}))?\s*([a-z]{3}|[₾$€£¥])?$/i.exec(
      value.trim(),
    );
  if (!match || (match[1] && match[4])) return;
  const unit = (match[1] || match[4] || "").toUpperCase();
  const currency = symbols[unit] ?? unit;
  if (currency && !currencies.has(currency)) return;
  return {
    currency,
    cents: Number(match[2]) * 100 + Number((match[3] || "").padEnd(2, "0")),
  };
}

function spending(copies: Copy[]) {
  const totals = new Map<
    string,
    { currency: string; cents: number; count: number }
  >();
  for (const copy of copies) {
    const price = purchasePrice(copy.price);
    if (!price) continue;
    const { currency, cents } = price;
    const bucket = totals.get(currency) ?? { currency, cents: 0, count: 0 };
    bucket.cents += cents;
    bucket.count++;
    totals.set(currency, bucket);
  }
  return [...totals.values()].sort(
    (a, b) => b.count - a.count || a.currency.localeCompare(b.currency),
  );
}

function distribution(copies: Copy[], group: Group) {
  const values = new Map<string, { name: string; count: number }>();
  for (const copy of copies) {
    for (const name of groups(copy, group)) {
      const key = name.toLowerCase();
      const item = values.get(key) ?? { name, count: 0 };
      item.count++;
      values.set(key, item);
    }
  }
  return [...values.values()].sort(
    (a, b) =>
      (group === "decade" ? 0 : b.count - a.count) ||
      a.name.localeCompare(b.name, "en"),
  );
}

function album({ id, artist, title, cover, rating }: Copy) {
  return { id, artist, title, cover, rating };
}

// Do not forward source rows, individual prices or acquisition dates to the UI.
export function statistics(copies: Copy[]) {
  const dated = copies
    .filter((c) => c.acquired)
    .sort((a, b) => b.acquired.localeCompare(a.acquired));
  const years = new Map<string, number>();
  for (const copy of dated) {
    const year = copy.acquired.slice(0, 4);
    years.set(year, (years.get(year) ?? 0) + 1);
  }
  let cumulative = 0;
  const growth = [...years].reverse().map(([name, added]) => {
    cumulative += added;
    return { name, added, count: cumulative };
  });
  const rated = copies
    .filter((c) => c.rating)
    .sort((a, b) => Number(b.rating) - Number(a.rating));
  return {
    albums: copies.length,
    spending: spending(copies),
    artists: distribution(copies, "artist"),
    genres: distribution(copies, "genre"),
    decades: distribution(copies, "decade"),
    growth,
    recent: dated.slice(0, 5).map(album),
    highest: rated.slice(0, 5).map(album),
    covers: copies.flatMap((c) => (c.cover ? [c.cover] : [])).slice(0, 6),
  };
}
