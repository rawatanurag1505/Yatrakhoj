import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM. Each feature has its own key env var (32 bytes, base64); a missing or wrong-size key returns null so callers fail closed.
export const keyFrom = (env: string) => { const k = Buffer.from(process.env[env] ?? "", "base64"); return k.length === 32 ? k : null; };

// output: iv (12) | tag (16) | ciphertext
export function encrypt(data: Buffer, key: Buffer) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv), ct = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
// throws if the data was changed or the key is different
export function decrypt(data: Buffer, key: Buffer) {
  const d = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  d.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([d.update(data.subarray(28)), d.final()]);
}
