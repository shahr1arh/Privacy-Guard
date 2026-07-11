import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;

/**
 * Retrieve the 32-byte encryption key from environment.
 * Expects a 64-character hex string in ENCRYPTION_KEY.
 */
function getKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  if (!key || key.length !== 64) {
    throw new Error(
      "ENCRYPTION_KEY must be a 64-character hex string (32 bytes). " +
        'Generate with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
    );
  }
  return Buffer.from(key, "hex");
}

/**
 * Encrypt plaintext using AES-256-GCM.
 * Returns a storage-friendly string in the format: iv:authTag:encryptedText (all hex-encoded).
 */
export function encryptData(text: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
}

/**
 * Decrypt an AES-256-GCM encrypted payload.
 * Expects the iv:authTag:encryptedText format produced by encryptData.
 */
export function decryptData(cipherText: string): string {
  const key = getKey();
  const parts = cipherText.split(":");

  if (parts.length !== 3) {
    throw new Error(
      "Invalid encrypted payload format. Expected iv:authTag:encryptedText"
    );
  }

  const [ivHex, authTagHex, encrypted] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

/**
 * Encrypt a JSON-serializable value.
 */
export function encryptJSON(data: unknown): string {
  return encryptData(JSON.stringify(data));
}

/**
 * Decrypt a payload back into a parsed JSON value.
 */
export function decryptJSON<T = unknown>(cipherText: string): T {
  return JSON.parse(decryptData(cipherText)) as T;
}
