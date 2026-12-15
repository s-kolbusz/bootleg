import { describe, expect, it } from "vitest";
import { fromOtherUpload } from "./extractLink";

const meta = (extract_id?: string) => ({ meta: { extract_id } });

describe("fromOtherUpload", () => {
  it("is true only when the saved result names a different upload than the stored one", () => {
    expect(fromOtherUpload(meta("2026-12-06T02:34:40Z"), { extractId: "2026-12-15T14:20:36Z" })).toBe(true);
    expect(fromOtherUpload(meta("2026-12-06T02:34:40Z"), { extractId: "2026-12-06T02:34:40Z" })).toBe(false);
  });

  it("trusts results saved before the link existed", () => {
    expect(fromOtherUpload(meta(undefined), { extractId: "2026-12-15T14:20:36Z" })).toBe(false);
  });
});
