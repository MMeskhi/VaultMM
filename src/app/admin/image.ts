import sharp from "sharp";

export async function processPhoto(file: File) {
  const photo = sharp(await file.arrayBuffer(), { limitInputPixels: 50000000 });
  if (!["jpeg", "png", "webp"].includes((await photo.metadata()).format))
    throw new Error("Unsupported photo.");
  return photo
    .rotate()
    .resize({
      width: 2400,
      height: 2400,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 90 })
    .toBuffer();
}
