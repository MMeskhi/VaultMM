import { AwsClient } from "aws4fetch";

function storage(key: string) {
  const {
    R2_ACCOUNT_ID: account,
    R2_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;
  if (
    !account ||
    !/^[a-f0-9]{32}$/.test(account) ||
    !bucket ||
    !/^[a-z0-9-]+$/.test(bucket) ||
    !accessKeyId ||
    !secretAccessKey
  )
    throw new Error("Missing R2 configuration.");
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
    headers: { "Content-Type": "image/webp" },
    body: new Uint8Array(image),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Photo upload failed.");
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
