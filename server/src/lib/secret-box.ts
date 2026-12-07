import crypto from 'crypto';

/**
 * Small envelope for secrets that must be stored in the database (for example
 * the Gemini API key). AES-256-GCM gives confidentiality plus tamper detection:
 * a modified ciphertext fails to decrypt instead of yielding garbage.
 *
 * The key is derived from SETTINGS_ENCRYPTION_KEY (preferred) or JWT_SECRET, so
 * rotating that secret invalidates stored secrets — they then read as
 * "not configured" and an administrator re-enters them.
 */

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';

const deriveKey = (): Buffer =>
  crypto
    .createHash('sha256')
    .update(process.env.SETTINGS_ENCRYPTION_KEY || process.env.JWT_SECRET || 'midrock-settings')
    .digest();

export const encryptSecret = (plain: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [
    VERSION,
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
};

/** Returns null when the payload cannot be decrypted (secret rotated, tampered). */
export const decryptSecret = (payload: string): string | null => {
  try {
    const [version, ivPart, tagPart, dataPart] = payload.split('.');
    if (version !== VERSION || !ivPart || !tagPart || !dataPart) return null;

    const decipher = crypto.createDecipheriv(ALGORITHM, deriveKey(), Buffer.from(ivPart, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataPart, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
};

/** Masked hint such as "••••••••4f2a" — safe to show in the UI. */
export const maskSecret = (value: string): string => {
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '••••';
  return `${'•'.repeat(8)}${trimmed.slice(-4)}`;
};
