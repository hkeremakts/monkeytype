import { Plugin } from "vite";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import path from "node:path";

const frontend = path.dirname(import.meta.dirname);
const sourceDir = path.join(frontend, "src/ts");
const replacementDir = path.join(sourceDir, "standalone");
/** Files for the site's root: web.config, icons, robots.txt, readme */
const siteFilesDir = path.join(frontend, "standalone");

/** Pages opened by their own address: each gets a real file on the server */
const pages = ["about", "account", "settings"];

/** Copied from `static`, but only for monkeytype's own site */
const notOurs = [
  ".well-known",
  "contributors.json",
  "supporters.json",
  "sitemap.xml",
  "version.json",
  "images/fav.png",
  "images/githubbanner2.png",
  "images/icons",
  "images/merch2.png",
  "images/merch3.png",
  "images/merch4.png",
  "images/mt-icon-512.png",
  "images/mtfulllogo.png",
  "images/mtsocial.png",
  "images/plushiebanner.png",
];

/** The original file of each replacement: `standalone/a/b.ts` is for `a/b.ts` */
export function getReplacements(): Map<string, string> {
  return new Map(
    readdirSync(replacementDir, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => [
        path.join(sourceDir, file),
        path.join(replacementDir, file),
      ]),
  );
}

/** Replaces the only match, so a change to the page can't go unnoticed. */
function replaceOnce(
  html: string,
  search: RegExp,
  replacement: string,
): string {
  const matches = html.match(new RegExp(search.source, "g"))?.length ?? 0;
  if (matches !== 1) {
    throw new Error(
      `standalone: expected one match for ${search} in index.html, got ${matches}`,
    );
  }
  return html.replace(search, () => replacement);
}

/** index.html with the site's own head, and nothing loaded from other sites. */
export function standaloneHtml(html: string, siteName: string): string {
  const head = `<meta name="description" content="A typing test that shows which finger presses the next key." />
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/svg+xml" href="/images/favicon/favicon.svg" />
    <link rel="apple-touch-icon" sizes="180x180" href="/images/favicon/apple-touch-icon.png" />`;

  let result = html.replace(/\s*<link rel="preconnect"[^>]*>/g, "");
  result = replaceOnce(
    result,
    /<title>[^<]*<\/title>/,
    `<title>${siteName}</title>`,
  );
  result = replaceOnce(
    result,
    /<link\s+rel="icon"[\s\S]*<meta name="twitter:card"[^>]*>/,
    head,
  );
  // without the line that sends people to monkeytype's support
  const warnings = replaceOnce(
    readFileSync(path.join(frontend, "src/html/warnings.html"), "utf8"),
    /<span>\s*If that doesn't help contact support[^<]*<\/span>/,
    "",
  );
  result = replaceOnce(
    result,
    /<load src="html\/warnings\.html" \/>/,
    warnings,
  );
  return replaceOnce(
    result,
    /<script\s+src="https:\/\/www\.google\.com\/recaptcha[^>]*><\/script>/,
    "",
  );
}

/**
 * Builds the site for a plain web server (`vite build --mode standalone`):
 * swaps the files in `src/ts/standalone` for their originals, so the code for
 * ads, tracking and accounts isn't in the build at all.
 */
export function standalone(options: { siteName: string }): Plugin {
  const replacements = getReplacements();
  const used = new Set<string>();
  let outDir = "";

  return {
    name: "standalone",
    enforce: "pre",

    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },

    async resolveId(source, importer, resolveOptions) {
      if (!/^\.{1,2}(\/|$)/.test(source)) return null;
      const resolved = await this.resolve(source, importer, {
        ...resolveOptions,
        skipSelf: true,
      });
      if (resolved === null) return null;
      const replacement = replacements.get(resolved.id);
      if (replacement === undefined) return resolved;
      used.add(replacement);
      return replacement;
    },

    transformIndexHtml: {
      order: "pre",
      handler: (html) => standaloneHtml(html, options.siteName),
    },

    buildEnd(error) {
      if (error !== undefined) return;
      const unused = [...replacements.values()].filter((it) => !used.has(it));
      if (unused.length > 0) {
        throw new Error(
          `standalone: nothing imports the original of ${unused.join(", ")}`,
        );
      }
    },

    closeBundle() {
      // also called after a failed build
      if (!existsSync(path.join(outDir, "index.html"))) return;

      for (const file of notOurs) {
        // throws if monkeytype renames one: look for the new name then
        statSync(path.join(outDir, file));
        rmSync(path.join(outDir, file), { recursive: true });
      }
      rmSync(path.join(outDir, "images/favicon"), { recursive: true });

      cpSync(siteFilesDir, outDir, { recursive: true });
      cpSync(path.join(frontend, "../LICENSE"), path.join(outDir, "LICENSE"));

      for (const page of pages) {
        mkdirSync(path.join(outDir, page), { recursive: true });
        cpSync(
          path.join(outDir, "index.html"),
          path.join(outDir, page, "index.html"),
        );
      }
    },
  };
}
