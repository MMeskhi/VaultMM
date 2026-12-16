import { AwsClient } from "aws4fetch";

export class StorageError extends Error {}

function setting(name: string) {
  const value = process.env[name]
    ?.trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!value || /[\s"']/.test(value) || value.startsWith(`${name}=`))
    throw new StorageError(`Check ${name} in the server environment.`);
  return value;
}

function storage(key: string) {
  const account = setting("R2_ACCOUNT_ID");
  const bucket = setting("R2_BUCKET");
  const accessKeyId = setting("R2_ACCESS_KEY_ID");
  const secretAccessKey = setting("R2_SECRET_ACCESS_KEY");
  if (!/^[a-f0-9]{32}$/.test(account))
    throw new StorageError("R2_ACCOUNT_ID must contain the account ID only.");
  if (!/^[a-z0-9-]+$/.test(bucket))
    throw new StorageError("R2_BUCKET must contain the bucket name only.");
  if (!/^photos\/[a-f0-9-]+\.webp$/.test(key))
    throw new Error("Invalid object key.");
  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    region: "auto",
    service: "s3",
    retries: 2,
  });
  return {
    client,
    url: `https://${account}.r2.cloudflarestorage.com/${bucket}/${key}`,
  };
}

export async function putPhoto(key: string, image: Uint8Array) {
  const { client, url } = storage(key);
  const response = await client.fetch(url, {
    method: "PUT",
    // Next.js can forward the signed body as a stream, losing its inferred size.
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(image.byteLength),
    },
    body: new Uint8Array(image),
    redirect: "error",
  });
  if (response.status === 401 || response.status === 403)
    throw new StorageError(
      "R2 denied the upload. Check the S3 access keys and bucket write permission.",
    );
  if (response.status === 404)
    throw new StorageError(
      "R2 bucket not found. Check R2_ACCOUNT_ID and R2_BUCKET.",
    );
  if (!response.ok)
    throw new StorageError(`R2 upload failed (HTTP ${response.status}).`);
}

export async function removePhoto(key: string) {
  const { client, url } = storage(key);
  const response = await client.fetch(url, {
    method: "DELETE",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Photo removal failed.");
}

export async function readPhoto(key: string) {
  const { client, url } = storage(key);
  const signed = await client.sign(`${url}?X-Amz-Expires=120`, {
    aws: { signQuery: true },
  });
  return signed.url;
}
