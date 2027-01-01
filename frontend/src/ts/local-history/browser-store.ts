import { DBSchema, openDB } from "idb";

import {
  ChartEntry,
  emptyLibrary,
  HistoryStore,
  Library,
  LocalResult,
} from "./store";

type HistoryDB = DBSchema & {
  results: { key: string; value: LocalResult };
  charts: { key: string; value: ChartEntry };
  library: { key: "library"; value: Library };
};

/** Browsers can leave a database waiting forever: the site has to start. */
const OPEN_TIMEOUT = 5000;

async function openHistoryStore(): Promise<HistoryStore> {
  const db = await openDB<HistoryDB>("typing-history", 1, {
    upgrade(newDb) {
      newDb.createObjectStore("results", { keyPath: "_id" });
      newDb.createObjectStore("charts", { keyPath: "_id" });
      newDb.createObjectStore("library");
    },
    // lets a newer version of the site in another tab change the database
    blocking: () => db.close(),
  });

  return {
    getResults: async () => db.getAll("results"),
    getCharts: async () => db.getAll("charts"),
    getChartIds: async () => db.getAllKeys("charts"),
    getChart: async (resultId) => db.get("charts", resultId),

    putResults: async (results, charts) => {
      const transaction = db.transaction(["results", "charts"], "readwrite");
      await Promise.all([
        ...results.map(async (it) =>
          transaction.objectStore("results").put(it),
        ),
        ...charts.map(async (it) => transaction.objectStore("charts").put(it)),
        transaction.done,
      ]);
      askToKeep();
    },

    getLibrary: async () => ({
      ...emptyLibrary(),
      ...(await db.get("library", "library")),
    }),

    // one transaction, so another tab can't write in between
    updateLibrary: async (change) => {
      const transaction = db.transaction("library", "readwrite");
      const library = {
        ...emptyLibrary(),
        ...(await transaction.store.get("library")),
      };
      change(library);
      await transaction.store.put(library, "library");
      await transaction.done;
    },
  };
}

/** Asks the browser not to delete the history when the disk gets full. */
function askToKeep(): void {
  if (!("storage" in navigator)) return;
  void navigator.storage.persist().catch(() => false);
}

let store: Promise<HistoryStore> | undefined;

/** The history in this browser's database. Throws if it can't be used. */
export async function getHistoryStore(): Promise<HistoryStore> {
  store ??= Promise.race([
    openHistoryStore(),
    new Promise<never>((_, reject) => {
      setTimeout(
        () => reject(new Error("The browser didn't open the database")),
        OPEN_TIMEOUT,
      );
    }),
  ]);
  return store;
}
