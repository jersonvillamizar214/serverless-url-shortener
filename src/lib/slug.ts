// Base58 — the Bitcoin alphabet. It is base62 minus the four characters that get
// misread in a font or over the phone: 0 / O and I / l. A short link is often
// typed by hand, so ambiguity costs.
const ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export const SLUG_LENGTH = 7;

/**
 * Random slugs, not a counter.
 *
 * A sequential id would be shorter, but it also makes every link guessable —
 * knowing /a3 exists tells you /a4 probably does too. With 58^7 ≈ 2.2 × 10¹²
 * possibilities, guessing is not a strategy.
 *
 * crypto.getRandomValues is available in the Workers runtime; Math.random is not
 * suitable here (it is not cryptographically random).
 */
export function generateSlug(length = SLUG_LENGTH): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);

  let slug = "";
  for (const byte of bytes) {
    slug += ALPHABET[byte % ALPHABET.length];
  }
  return slug;
}

const SLUG_PATTERN = new RegExp(`^[${ALPHABET}]{3,32}$`);

export const isValidSlug = (slug: string): boolean => SLUG_PATTERN.test(slug);

/** Paths the shortener owns — a custom slug can never shadow them. */
export const RESERVED = new Set(["api", "favicon.ico", "robots.txt", "_health"]);
