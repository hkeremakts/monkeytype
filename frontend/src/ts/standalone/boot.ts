import { setAuthState } from "../auth/state";
import { loadFromLocalStorage } from "../config/lifecycle";
import { initConnection } from "../states/connection";
import { setAppReady } from "../states/core";

/** App startup without a server: only the config to load, always signed out. */
export async function boot(): Promise<void> {
  initConnection();
  const configLoaded = loadFromLocalStorage();
  // auth stays unavailable: the router sends account pages to the test page
  setAuthState("signedOut");
  await configLoaded;
  setAppReady(true);
}
