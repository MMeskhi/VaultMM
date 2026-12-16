// Keep each phone photo below the host's function request limit.
export async function compact(file: File) {
  if (
    file.size <= 4_000_000 &&
    ["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn’t resize the photo.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size > 4_000_000)
          reject(new Error("Choose a smaller photo."));
        else resolve(blob);
      },
      "image/jpeg",
      0.9,
    ),
  );
}

export async function uploadPhoto(file: File): Promise<string> {
  const body = new FormData();
  body.set("photo", await compact(file));
  const response = await fetch("/admin/upload", { method: "POST", body });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result.id;
}
