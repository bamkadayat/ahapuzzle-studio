import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Encrypts secrets before they are stored, with AES-256-GCM. `purpose` is part
 * of the check, so a value copied into another column can't be read there.
 */
const VERSION = "v1";

function key(): Buffer {
  const bytes = Buffer.from(process.env.TOKEN_ENCRYPTION_KEY ?? "", "base64");
  if (bytes.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes in base64.");
  return bytes;
}

export function canEncrypt(): boolean {
  try {
    return Boolean(key());
  } catch {
    return false;
  }
}

export function encrypt(text: string, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(purpose));
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** Throws if the value was changed, or was encrypted with another key or purpose. */
export function decrypt(value: string, purpose: string): string {
  const [version, iv, tag, data] = value.split(".");
  if (version !== VERSION || !iv || !tag || !data) throw new Error("This isn't an encrypted value.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"), { authTagLength: 16 })
    .setAAD(Buffer.from(purpose))
    .setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
