import { describe, expect, it } from "vitest";
// @ts-ignore: Node types may or may not be installed (wrangler pulls them in); vitest runs this file in Node
import { readFileSync } from "node:fs";
import { DUR, EASE } from "./motion";

const css: string = readFileSync(new URL("../index.css", import.meta.url), "utf8");

const cssVar = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`--${name} is missing from index.css`);
  return m[1].trim();
};

describe("motion tokens", () => {
  it("has the same durations in CSS and in motion.ts", () => {
    for (const [name, seconds] of Object.entries(DUR)) {
      expect(cssVar(`dur-${name}`)).toBe(`${Math.round(seconds * 1000)}ms`);
    }
  });

  it("has the same easings in CSS and in motion.ts", () => {
    for (const [name, curve] of Object.entries(EASE)) {
      expect(cssVar(`ease-${name}`).replace(/\s/g, "")).toBe(`cubic-bezier(${curve.join(",")})`);
    }
  });
});
