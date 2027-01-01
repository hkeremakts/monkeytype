import { batch } from "solid-js";

import * as ServerConfiguration from "../ape/server-configuration";
import { setAuthAvailable, setAuthState, setAuthUser } from "../auth/state";
import { loadFromLocalStorage } from "../config/lifecycle";
import { localUser } from "../local-history/api";
import { getHistoryStore } from "../local-history/browser-store";
import { initConnection } from "../states/connection";
import { setAppReady } from "../states/core";
import { showNoticeNotification } from "../states/notifications";

/**
 * App startup without a server: loads the config, and signs in the one user
 * there is, whose tests are in the browser.
 */
export async function boot(): Promise<void> {
  initConnection();
  const configLoaded = loadFromLocalStorage();
  void ServerConfiguration.sync();
  await openHistory();
  await configLoaded;
  setAppReady(true);
}

async function openHistory(): Promise<void> {
  try {
    await getHistoryStore();
    batch(() => {
      setAuthAvailable(true);
      setAuthUser({ ...localUser, emailVerified: true, methods: [] });
      setAuthState("signedIn");
    });
  } catch (e) {
    console.error("The history can't be opened", e);
    // auth stays unavailable: the router sends account pages to the test page
    setAuthState("signedOut");
    showNoticeNotification(
      "This browser doesn't let the site save anything, so your tests are not kept.",
      { durationMs: 10000 },
    );
  }
}
