import { envConfig } from "virtual:env-config";

/** The name visitors see. */
export const siteName = envConfig.siteName;

/**
 * True in the standalone build (`vite build --mode standalone`): a copy of the
 * site without a server, so without accounts, leaderboards, ads and tracking.
 * Whole files it replaces are in `src/ts/standalone` (see
 * vite-plugins/standalone.ts).
 */
export const isStandalone = envConfig.isStandalone;

/** The code of this copy: the license asks for a link to it. */
export const sourceUrl =
  "https://github.com/hkeremakts/monkeytype/tree/fingertype";
