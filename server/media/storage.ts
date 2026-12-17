import { createHash, randomBytes } from "node:crypto";
import { IMAGE_TYPES, type ImageFormat } from "@/lib/images";

/**
 * The only module that talks to Cloudinary. The API secret stays here: the
 * browser gets a signature that allows one upload, under a name chosen here.
 */
const FOLDER = "ahapuzzle";
/** 144 random bits, so nobody can guess the link of an unpublished image. */
export const STORAGE_KEY = /^ahapuzzle\/[\w-]{24}$/;

const TIMEOUT = 8_000;

function account() {
  const url = URL.parse(process.env.CLOUDINARY_URL ?? "");
  if (url?.protocol !== "cloudinary:" || !url.username || !url.password || !url.hostname)
    throw new Error("CLOUDINARY_URL is missing or invalid.");
  return { cloud: url.hostname, key: decodeURIComponent(url.username), secret: decodeURIComponent(url.password) };
}

/** Cloudinary's signature: the sorted fields followed by the secret. */
export function sign(fields: Record<string, string>, secret: string): string {
  const text = Object.keys(fields).sort().map((name) => `${name}=${fields[name]}`).join("&");
  return createHash("sha1").update(text + secret).digest("hex");
}

function signed(fields: Record<string, string>) {
  const { cloud, key, secret } = account();
  const all = { ...fields, timestamp: String(Math.floor(Date.now() / 1000)) };
  return {
    endpoint: `https://api.cloudinary.com/v1_1/${cloud}/image`,
    fields: { ...all, api_key: key, signature: sign(all, secret) } as Record<string, string>,
  };
}

export type UploadPermission = { url: string; fields: Record<string, string>; storageKey: string };

/** Cloudinary accepts it for one hour, and refuses any field the browser changes. */
export function allowUpload(): UploadPermission {
  const storageKey = `${FOLDER}/${randomBytes(18).toString("base64url")}`;
  const { endpoint, fields } = signed({
    public_id: storageKey,
    overwrite: "false",
    allowed_formats: Object.keys(IMAGE_TYPES).join(","),
    // Saved again on arrival, which removes hidden details such as where a photo was taken.
    transformation: "c_limit,h_4096,w_4096",
  });
  return { url: `${endpoint}/upload`, fields, storageKey };
}

export type StoredImage = { url: string; format: ImageFormat; width: number; height: number; sizeBytes: number };

/** Asks Cloudinary what was really stored, instead of trusting the browser. */
export async function findStored(storageKey: string): Promise<StoredImage | null> {
  const { cloud, key, secret } = account();
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/image/upload/${encodeURIComponent(storageKey)}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Cloudinary answered ${response.status}.`);
  const { secure_url: url, format, width, height, bytes: sizeBytes } = await response.json();
  if (!(format in IMAGE_TYPES)) return null;
  return { url, format, width, height, sizeBytes };
}

/** Succeeds when the file is already gone, so a failed delete can be tried again. */
export async function removeStored(storageKey: string): Promise<void> {
  const { endpoint, fields } = signed({ public_id: storageKey, invalidate: "true" });
  const response = await fetch(`${endpoint}/destroy`, {
    method: "POST",
    body: new URLSearchParams(fields),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const { result } = response.ok ? await response.json() : { result: response.status };
  if (result !== "ok" && result !== "not found") throw new Error(`Cloudinary answered ${result}.`);
}
