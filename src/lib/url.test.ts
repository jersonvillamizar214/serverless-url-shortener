import { describe, expect, it } from "vitest";
import { validateUrl } from "./url";
import { isValidSlug, RESERVED, SLUG_LENGTH, generateSlug } from "./slug";

describe("validateUrl", () => {
  it("accepts normal http and https links", () => {
    expect(validateUrl("https://example.com").ok).toBe(true);
    expect(validateUrl("http://example.com/a/b?c=1#d").ok).toBe(true);
    expect(validateUrl("  https://example.com  ").ok).toBe(true); // trimmed
  });

  it("rejects anything that isn't a URL", () => {
    expect(validateUrl("").ok).toBe(false);
    expect(validateUrl("example.com").ok).toBe(false); // no scheme
    expect(validateUrl("not a url").ok).toBe(false);
  });

  // A shortener is an open redirect by design — these are the attacks it invites.
  it("blocks dangerous schemes (XSS via javascript: / data:)", () => {
    expect(validateUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateUrl("data:text/html,<script>alert(1)</script>").ok).toBe(false);
    expect(validateUrl("file:///etc/passwd").ok).toBe(false);
  });

  it("blocks private and loopback hosts (SSRF)", () => {
    for (const url of [
      "http://localhost:8080/admin",
      "http://127.0.0.1/",
      "http://10.0.0.5/internal",
      "http://192.168.1.1/router",
      "http://169.254.169.254/latest/meta-data/", // the cloud metadata endpoint
      "http://172.16.0.1/",
    ]) {
      expect(validateUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects absurdly long URLs", () => {
    expect(validateUrl("https://example.com/" + "a".repeat(3000)).ok).toBe(false);
  });
});

describe("slugs", () => {
  it("generates slugs of the right length", () => {
    expect(generateSlug()).toHaveLength(SLUG_LENGTH);
    expect(generateSlug(12)).toHaveLength(12);
  });

  // Base58: the four characters that get misread (0/O and I/l) are not in the
  // alphabet at all, so a slug can never be transcribed wrong.
  it("never emits ambiguous characters (0, O, I, l)", () => {
    const sample = Array.from({ length: 200 }, () => generateSlug()).join("");
    expect(sample).not.toMatch(/[0OIl]/);
  });

  it("produces distinct slugs", () => {
    const slugs = new Set(Array.from({ length: 1000 }, () => generateSlug()));
    expect(slugs.size).toBe(1000); // 58^7 ≈ 2.2e12 — collisions are not a concern
  });

  it("validates custom aliases", () => {
    expect(isValidSlug("miDemo")).toBe(true);
    expect(isValidSlug("mi-alias")).toBe(false); // dashes aren't in the alphabet
    expect(isValidSlug("ab")).toBe(false); // too short
    expect(isValidSlug("l0l")).toBe(false); // uses the excluded 0 and l
  });

  it("reserves its own routes so an alias can't shadow them", () => {
    expect(RESERVED.has("api")).toBe(true);
    expect(RESERVED.has("_health")).toBe(true);
  });
});
