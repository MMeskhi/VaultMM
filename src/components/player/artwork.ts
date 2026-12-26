export type Photo = { id: string; role: string; preview?: string };

export function textureUrl(photo: Photo) {
  if (photo.preview?.startsWith("blob:")) return photo.preview;
  return `/artwork/${photo.id}?texture${photo.preview ? "&preview" : ""}`;
}
// Keep one public cover decoded between shelf selection, lift and WebGL.
// A different selection replaces it. Never retain private editor previews.
type Cover = {
  id: string;
  full: Promise<HTMLImageElement | undefined>;
  thumb?: HTMLImageElement;
};
let current: Cover | undefined;
let expiry: number | undefined;
export function preparedCover(id: string) {
  return current?.id === id ? current : undefined;
}
export function prepareCover(id: string) {
  if (current?.id === id) return current;
  const image = new Image();
  image.fetchPriority = "high";
  image.decoding = "async";
  image.src = textureUrl({ id, role: "Front" });
  const cover: Cover = {
    id,
    full: image.decode().then(
      () => image,
      () => undefined,
    ),
  };
  current = cover;
  const thumb = new Image();
  thumb.src = `/artwork/${id}?thumb`;
  void thumb.decode().then(
    () => {
      cover.thumb = thumb;
    },
    () => {},
  );
  clearTimeout(expiry);
  expiry = window.setTimeout(() => {
    current = undefined;
  }, 15000);
  return cover;
}
