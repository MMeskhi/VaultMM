export async function uploadPhoto(file: File): Promise<string> {
  const body = new FormData();
  body.set("photo", file);
  const response = await fetch("/admin/upload", { method: "POST", body });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result.id;
}
