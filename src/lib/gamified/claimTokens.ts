// Claim tokens / idempotency nonces using crypto.randomBytes
// Gamified feature module - provides cryptographically secure random tokens
// for claim idempotency and replay protection.

import { randomBytes } from 'crypto';

/**
 * Generates a cryptographically secure random claim token (idempotency nonce).
 * Returns a URL-safe base64 string suitable for use as an idempotency key.
 *
 * @param length - Number of random bytes to generate (default 16 -> 22 chars base64)
 * @returns A random hex string token
 */
export const generateClaimToken = (length: number = 16): string => {
  if (typeof window === 'undefined' || !window.crypto) {
    // Fallback for non-browser environments (Node.js)
    return randomBytes(length).toString('hex');
  }
  const array = new Uint8Array(length);
  window.crypto.getRandomValues(array);
  return Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
};

/**
 * Generates a shorter URL-safe claim token suitable for URLs/form fields.
 * @param length - Number of random bytes (default 12)
 * @returns Base64url-encoded token without padding
 */
export const generateClaimTokenUrlSafe = (length: number = 12): string => {
  if (typeof window === 'undefined' || !window.crypto) {
    return randomBytes(length).toString('base64url');
  }
  const array = new Uint8Array(length);
  window.crypto.getRandomValues(array);
  // Manual base64url encoding without padding
  const base64chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let result = '';
  for (let i = 0; i < array.length; i += 3) {
    const b0 = array[i];
    const b1 = array[i + 1] ?? 0;
    const b2 = array[i + 2] ?? 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    result += base64chars[(triple >> 18) & 63];
    result += base64chars[(triple >> 12) & 63];
    result += base64chars[(triple >> 6) & 63];
    result += base64chars[triple & 63];
  }
  // Remove padding chars
  return result.replace(/=+$/, '');
};

/**
 * Validates that a claim token is a non-empty hex string of expected length.
 */
export const isValidClaimToken = (token: string | undefined, expectedBytes: number = 16): boolean => {
  if (!token || typeof token !== 'string') return false;
  const expectedHexLength = expectedBytes * 2;
  return /^[0-9a-fA-F]+$/.test(token) && token.length === expectedHexLength;
};

export interface IdempotencyKey {
  token: string;
  createdAt: number;
  expiresAt: number;
}

export const createIdempotencyKey = (ttlMs: number = 300000): IdempotencyKey => {
  const now = Date.now();
  return {
    token: generateClaimToken(),
    createdAt: now,
    expiresAt: now + ttlMs,
  };
};

export const isIdempotencyKeyExpired = (key: IdempotencyKey): boolean => {
  return Date.now() > key.expiresAt;
};
