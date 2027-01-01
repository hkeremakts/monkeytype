import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  getReplacements,
  standalone,
  standaloneHtml,
} from "../../vite-plugins/standalone";

const src = path.resolve(import.meta.dirname, "../../src");

/** Names a module exports at runtime (types don't matter to a build). */
function exportedNames(file: string): string[] {
  const code = readFileSync(file, "utf8");
  return [
    ...code.matchAll(
      /^export (?:default )?(?:async )?(?:function|const|let|class) (\w+)|^export (default) \w+;/gm,
    ),
  ].map((match) => (match[1] ?? match[2]) as string);
}

describe("standalone build", () => {
  const replacements = [...getReplacements()];

  it("replaces everything that talks to monkeytype's services", () => {
    const names = replacements.map(([original]) =>
      path.relative(path.join(src, "ts"), original),
    );

    expect(names).toEqual(
      expect.arrayContaining([
        "ape/adapters/ts-rest-adapter.ts",
        "boot.ts",
        "integrations/ads/index.ts",
        "integrations/analytics.ts",
        "integrations/sentry.ts",
      ]),
    );
  });

  it.for(replacements)("%s has an original with the same exports", (pair) => {
    const [original, replacement] = pair;

    expect(existsSync(original)).toBe(true);
    expect(exportedNames(original).length).toBeGreaterThan(0);
    expect(exportedNames(replacement)).toEqual(
      expect.arrayContaining(exportedNames(original)),
    );
  });

  it.for([".", "./index", "../ape"])(
    "replaces a file imported as %s",
    async (source) => {
      const original = path.join(src, "ts/ape/index.ts");
      const resolveId = standalone({ siteName: "fingertype" })
        .resolveId as unknown as (
        this: { resolve: () => Promise<{ id: string }> },
        source: string,
        importer: string,
        options: object,
      ) => Promise<unknown>;

      const resolved = await resolveId.call(
        { resolve: async () => ({ id: original }) },
        source,
        path.join(src, "ts/ape/user.ts"),
        {},
      );

      expect(resolved).toBe(getReplacements().get(original));
    },
  );

  describe("html", () => {
    const html = standaloneHtml(
      readFileSync(path.join(src, "index.html"), "utf8"),
      "fingertype",
    );

    it("has no trace of monkeytype or other sites", () => {
      expect(html).not.toMatch(/monkeytype|miodec/i);
      expect(html.match(/https?:\/\/[^"' ]+/g)).toBeNull();
    });

    it("keeps what the app needs", () => {
      expect(html).toContain("<title>fingertype</title>");
      expect(html).toContain('id="nocss"');
      expect(html).toContain("<noscript");
      expect(html).toContain('src="ts/index.tsx"');
      expect(html).toContain("@layer utilities;");
      expect(html).toContain('href="styles/index.scss"');
      expect(html).toContain("firstPaintThemeCss");
    });

    it("fails instead of leaving something in when the page changes", () => {
      expect(() => standaloneHtml("<html></html>", "fingertype")).toThrow(
        "index.html",
      );
    });
  });
});
