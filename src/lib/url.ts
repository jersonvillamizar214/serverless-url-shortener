/**
 * Validates a destination URL.
 *
 * A URL shortener is an open redirect by design, which makes it a natural tool
 * for phishing and for reaching things it shouldn't. So the rules are strict:
 *
 *   · only http/https — no javascript:, data:, file:
 *   · no localhost or private/loopback addresses (SSRF: a link that makes the
 *     edge fetch an internal service on your behalf)
 *   · a length cap, so a link can't be used to stuff megabytes into storage
 */

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const MAX_LENGTH = 2048;

const PRIVATE_HOST =
  /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?)/i;

export type ValidationResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

export function validateUrl(input: string): ValidationResult {
  const raw = input.trim();

  if (!raw) return { ok: false, error: "La URL está vacía." };
  if (raw.length > MAX_LENGTH) {
    return { ok: false, error: `La URL supera ${MAX_LENGTH} caracteres.` };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: "No es una URL válida (¿falta https://?)." };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: "Solo se permiten enlaces http:// o https://." };
  }

  if (PRIVATE_HOST.test(parsed.hostname)) {
    return { ok: false, error: "No se permiten direcciones locales o privadas." };
  }

  return { ok: true, url: parsed.toString() };
}
