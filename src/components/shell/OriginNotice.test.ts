import { describe, expect, it } from "vitest";
import { isOfficialHost } from "./OriginNotice";

describe("isOfficialHost", () => {
  it("accepts the original and local development", () => {
    for (const h of ["bootleg.kolbusz.xyz", "localhost", "127.0.0.1"]) expect(isOfficialHost(h)).toBe(true);
  });
  it("flags any other domain, including look-alikes", () => {
    for (const h of ["bootleg-copy.pages.dev", "kolbusz.xyz", "bootleg.kolbusz.xyz.evil.com", "example.com"]) expect(isOfficialHost(h)).toBe(false);
  });
});
