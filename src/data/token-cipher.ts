import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** The OAuth tokens of the external calendars are stored encrypted (AES-256-GCM, D-28). */
export interface TokenCipher {
  encrypt(text: string): string;
  decrypt(sealed: string): string;
}

export const MIN_ENCRYPTION_KEY_LENGTH = 32;

export function createTokenCipher(secret: string): TokenCipher {
  if (typeof secret !== "string" || secret.length < MIN_ENCRYPTION_KEY_LENGTH) {
    throw new Error(`The encryption key must have at least ${MIN_ENCRYPTION_KEY_LENGTH} characters`);
  }
  const key = createHash("sha256").update(secret, "utf8").digest();

  return {
    encrypt(text) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      return ["v1", iv, cipher.getAuthTag(), data].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
    },
    decrypt(sealed) {
      const [version, iv, tag, data] = sealed.split(".");
      if (version !== "v1" || !iv || !tag || data === undefined) throw new Error("Unknown encrypted token format");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
    },
  };
}
