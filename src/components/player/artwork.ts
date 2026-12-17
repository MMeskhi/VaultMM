export type Photo = { id: string; role: string; preview?: string };

export function textureUrl(photo: Photo) {
  if (photo.preview?.startsWith("blob:")) return photo.preview;
  return `/artwork/${photo.id}?texture${photo.preview ? "&preview" : ""}`;
}
