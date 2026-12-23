import type { AlbumInput, Layout } from "@/catalog/album";
import { layoutPlan } from "@/catalog/packaging";
import styles from "./editor.module.css";

type Props = { album: AlbumInput; set: (layout?: Layout) => void };
const choice =
  "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-rule px-2 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper";
const colors = { Black: "#353536", White: "#faf9f5", Clear: "#c3d7db" };

export function Configurator({ album, set }: Props) {
  const { packaging, layout } = album;
  const count = album.discs.length;
  const pak = packaging === "Digipak";
  const sleeve = packaging === "Digisleeve";
  const tray =
    pak || packaging === "Jewel case" || packaging === "Double jewel case";
  const plan = layoutPlan(packaging, count, layout);
  const { names, places, free, booklet, inner, panels } = plan;
  function patch(changes: Layout) {
    set({ ...layout, ...changes });
  }
  function place(i: number, to: number) {
    const next = [...places];
    const occupied = places.indexOf(to);
    if (occupied >= 0) next[occupied] = places[i];
    next[i] = to;
    patch({
      places: next,
      booklet: pak ? (booklet === to ? places[i] : booklet) : undefined,
      inner:
        inner !== undefined && !next.includes(inner) && (to === 0 || to === 1)
          ? to
          : inner,
    });
  }
  return (
    <details className="mt-6 border-y border-rule py-4">
      <summary className="cursor-pointer font-medium">
        Customize packaging{" "}
        {layout && <span className="label ml-2 text-focus">Custom</span>}
      </summary>
      <div className="mt-5 grid gap-5">
        {pak && (
          <fieldset>
            <legend className="mb-2 text-sm">Fold-out panels</legend>
            <div className="flex gap-2">
              {([2, 3, 4] as const).map((n) => (
                <button
                  type="button"
                  key={n}
                  className={choice}
                  aria-pressed={panels === n}
                  onClick={() => {
                    if (layout?.panels !== n)
                      patch({
                        panels: n,
                        places: undefined,
                        booklet: undefined,
                      });
                  }}
                >
                  {n} panels
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {(tray || sleeve || count === 2) && (
          <div className="rounded-md bg-ink/5 p-4">
            <p className="label mb-3 text-center text-muted">
              {packaging === "Double jewel case" ? "Tray order" : "Open layout"}
            </p>
            <div className="mx-auto flex max-w-sm justify-center gap-1">
              {names.map((name, i) => {
                const disc = places.indexOf(i);
                const inward = inner === i;
                return (
                  <div key={name} className="min-w-0 flex-1 text-center">
                    <div className="relative grid aspect-square place-items-center border border-ink/20 bg-[#d7ccba]">
                      {disc >= 0 && (
                        <>
                          {tray && (
                            <span
                              className="absolute inset-[3%] rounded-sm"
                              style={{
                                background: colors[plan.tray],
                                opacity: plan.tray === "Clear" ? 0.55 : 1,
                              }}
                            />
                          )}
                          <span className="relative grid size-[86%] place-items-center rounded-full border border-ink/30 bg-paper font-display text-2xl italic text-ink">
                            {places.length < count ? "CD" : disc + 1}
                          </span>
                          {sleeve && (
                            <span
                              className={`absolute inset-y-0 w-1 bg-focus ${(i === 0) !== inward ? "left-0" : "right-0"}`}
                            />
                          )}
                        </>
                      )}
                      {(booklet === i ||
                        (packaging === "Jewel case" &&
                          plan.jewelInsert &&
                          i === 0)) &&
                        disc < 0 && (
                          <>
                            <span className="grid h-[82%] w-[78%] place-items-center bg-paper font-display text-sm italic">
                              Booklet
                            </span>
                            {pak && (
                              <span className="absolute inset-x-0 bottom-0 h-1/3 border-t border-ink/20 bg-[#c6b9a4]" />
                            )}
                            {sleeve && (
                              <span className="absolute inset-y-0 left-0 w-1 bg-focus" />
                            )}
                          </>
                        )}
                    </div>
                    <div className="mt-2 text-xs">{name}</div>
                  </div>
                );
              })}
            </div>
            {sleeve && (
              <p className="mt-2 text-center text-xs text-muted">
                The booklet slides out of the left edge. Orange marks the
                openings.
              </p>
            )}
            {pak && count === 3 && panels === 3 && places.length === 1 ? (
              <button
                type="button"
                className="mt-2 min-h-11 w-full text-sm underline"
                onClick={() =>
                  patch({ panels: 3, places: undefined, booklet: undefined })
                }
              >
                Show all three discs together
              </button>
            ) : (
              places.length < count && (
                <p className="mt-2 text-sm text-muted">
                  One disc is shown at a time. Use the disc selector in Preview.
                  {pak && count <= 4
                    ? " Select a panel count with room for each disc to show them together."
                    : ""}
                </p>
              )
            )}
          </div>
        )}
        {tray && (
          <fieldset>
            <legend className="mb-2 text-sm">Tray color</legend>
            <div className="flex gap-2">
              {(["Black", "White", "Clear"] as const).map((color) => (
                <button
                  type="button"
                  key={color}
                  aria-pressed={plan.tray === color}
                  onClick={() => patch({ tray: color })}
                  className={choice}
                >
                  <span
                    className="size-4 rounded-full border border-rule"
                    style={{ background: colors[color] }}
                  />
                  {color}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {(pak || sleeve || count === 2) && (
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            {places.map((pos, i) => (
              <label key={names[pos]}>
                {places.length === 1
                  ? "Disc position"
                  : `Disc ${i + 1} position`}
                <select
                  className={styles.input}
                  value={pos}
                  onChange={(e) => place(i, Number(e.target.value))}
                >
                  {names.map((name, index) => (
                    <option key={name} value={index}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {sleeve && (
              <label>
                Disc opening
                <select
                  className={styles.input}
                  value={inner ?? -1}
                  onChange={(e) =>
                    patch({
                      inner:
                        e.target.value === "-1"
                          ? undefined
                          : (Number(e.target.value) as 0 | 1),
                    })
                  }
                >
                  <option value={-1}>
                    Outer edge{places.length > 1 ? "s" : ""}
                  </option>
                  {places.map((p) => (
                    <option key={names[p]} value={p}>
                      {places.length > 1 ? `${names[p]} panel · ` : ""}Inner
                      edge
                    </option>
                  ))}
                </select>
              </label>
            )}
            {pak && free.length > 0 && (
              <label>
                Booklet pocket
                <select
                  className={styles.input}
                  value={booklet ?? -1}
                  onChange={(e) =>
                    patch({
                      booklet:
                        e.target.value === "-1"
                          ? undefined
                          : Number(e.target.value),
                    })
                  }
                >
                  <option value={-1}>No pocket</option>
                  {free.map((i) => (
                    <option value={i} key={names[i]}>
                      {names[i]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        <div>
          {(sleeve || packaging === "Cardboard sleeve") && (
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="size-5 accent-focus"
                checked={plan.notch}
                onChange={(e) => patch({ notch: e.target.checked })}
              />
              Thumb notch at disc openings
            </label>
          )}
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5 accent-focus"
              checked={plan.slipcase}
              onChange={(e) => patch({ slipcase: e.target.checked })}
            />
            Outer slipcase
          </label>
          {plan.slipcase && (
            <p className="text-sm text-muted">
              Uses your covers until you add separate slipcase photos in
              Artwork.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted">
            Open Preview to check the fit in 3D.
          </span>
          {layout && (
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => set()}
            >
              Reset layout
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
