import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, maskSecret } from './secret-box';

describe('secret-box', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret-for-encryption';
    delete process.env.SETTINGS_ENCRYPTION_KEY;
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
    delete process.env.SETTINGS_ENCRYPTION_KEY;
  });

  it('round-trips a secret', () => {
    const key = 'AIzaSyB-abcdefghijklmnopqrstuvwxyz-1234';
    const sealed = encryptSecret(key);

    expect(sealed).not.toContain(key);
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(decryptSecret(sealed)).toBe(key);
  });

  it('produces a different ciphertext each time', () => {
    const key = 'same-input-value';
    expect(encryptSecret(key)).not.toBe(encryptSecret(key));
  });

  it('rejects a tampered payload instead of returning garbage', () => {
    const sealed = encryptSecret('super-secret');
    const parts = sealed.split('.');
    const tampered = [parts[0], parts[1], parts[2], `${parts[3].slice(0, -4)}AAAA`].join('.');

    expect(decryptSecret(tampered)).toBeNull();
  });

  it('returns null when the encryption secret changed', () => {
    const sealed = encryptSecret('super-secret');
    process.env.JWT_SECRET = 'a-completely-different-secret';

    expect(decryptSecret(sealed)).toBeNull();
  });

  it('returns null for malformed input', () => {
    expect(decryptSecret('not-a-sealed-value')).toBeNull();
    expect(decryptSecret('v1.only.three')).toBeNull();
    expect(decryptSecret('')).toBeNull();
  });

  it('masks all but the last four characters', () => {
    expect(maskSecret('AIzaSyB-abcdefghijklmnop-1234')).toBe('••••••••1234');
    expect(maskSecret('abc')).toBe('••••');
    expect(maskSecret('  spaces-trimmed-9f3a  ')).toBe('••••••••9f3a');
  });
});
