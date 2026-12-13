// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// jsdom renders no vendor pseudo-elements, so this reads the stylesheet itself.
const css = readFileSync(fileURLToPath(new URL("../src/styles/globals.css", import.meta.url)), "utf8");

describe("globals.css", () => {
  it.each(["::-ms-reveal", "::-ms-clear"])("hides the browser's %s button in password fields", (pseudo) => {
    const rule = css.match(/[^{}]*\{[^{}]*\}/g)?.find((block) =>
      block.split("{")[0].includes(`input[type="password"]${pseudo}`),
    );
    expect(rule).toBeDefined();
    expect(rule).toMatch(/display:\s*none/);
  });
});
