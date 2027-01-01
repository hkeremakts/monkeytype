import { Config } from "@monkeytype/schemas/configs";

import { getConfigSnapshot } from "../../config/store";

/** The settings are only in this browser, and it has loaded them already. */
export async function fetchFromServer(): Promise<Config> {
  return getConfigSnapshot();
}

export async function applyFromServer(_remoteConfig: Config): Promise<void> {
  //
}
