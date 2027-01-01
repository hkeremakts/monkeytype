import { describe, expect, it } from "vitest";

import { getDefaultConfig } from "../../src/ts/constants/default-config";
import defaultResultFilters from "../../src/ts/constants/default-result-filters";
import { createLocalApi } from "../../src/ts/local-history/api";
import {
  readHistoryFile,
  toHistoryFile,
} from "../../src/ts/local-history/file";
import { HistoryStore } from "../../src/ts/local-history/store";
import {
  completedEvent,
  localResult,
  memoryStore,
} from "../__harness__/local-history";

/** A store with a few tests and one of everything else. */
async function filledStore(): Promise<HistoryStore> {
  const store = memoryStore();
  const { results, users, presets } = createLocalApi(async () => store);
  await users.createTag({ body: { tagName: "home_row" } });
  const [tag] = (await store.getLibrary()).tags;
  for (const event of [
    completedEvent({ tags: [tag?._id ?? ""], language: "turkish" }),
    completedEvent({ mode: "quote", mode2: "12", quoteLength: 1 }),
    completedEvent({ mode: "zen", mode2: "zen", stopOnLetter: true }),
    completedEvent({
      mode: "custom",
      mode2: "custom",
      testDuration: 300,
      chartData: "toolong",
      funbox: ["mirror"],
    }),
  ]) {
    expect((await results.add({ body: { result: event } })).status).toBe(200);
  }
  await presets.add({ body: { name: "mine", config: { mode: "words" } } });
  await users.addCustomTheme({
    body: { name: "mine", colors: getDefaultConfig().customThemeColors },
  });
  await users.addResultFilterPreset({ body: defaultResultFilters });
  await users.addQuoteToFavorites({
    body: { language: "turkish", quoteId: "4" },
  });
  return store;
}

async function contentOf(store: HistoryStore): Promise<unknown> {
  return [
    await store.getResults(),
    await store.getCharts(),
    await store.getLibrary(),
  ];
}

describe("history file", () => {
  it("brings everything to another browser", async () => {
    const store = await filledStore();
    const other = memoryStore();

    const loaded = await readHistoryFile(other, await toHistoryFile(store));

    expect(loaded).toEqual({ added: 4, known: 0, unreadable: 0 });
    expect(await contentOf(other)).toEqual(await contentOf(store));
  });

  it("adds to what is there and keeps it", async () => {
    const store = await filledStore();
    const file = await toHistoryFile(store);
    const [first] = await store.getResults();
    const changed = { ...localResult(), _id: first?._id ?? "", tags: [] };
    await store.putResults([changed, localResult({ _id: "new" })], []);
    await store.updateLibrary((library) => {
      library.favoriteQuotes = { turkish: ["7"], english: ["1"] };
    });
    const library = await store.getLibrary();

    const loaded = await readHistoryFile(store, file);

    expect(loaded).toEqual({ added: 0, known: 4, unreadable: 0 });
    const results = await store.getResults();
    expect(results).toHaveLength(5);
    expect(results).toContainEqual(changed);
    expect(await store.getLibrary()).toEqual({
      ...library,
      favoriteQuotes: { turkish: ["7", "4"], english: ["1"] },
    });
  });

  it("loads the rest when some tests can't be read", async () => {
    const file = JSON.parse(await toHistoryFile(await filledStore())) as {
      results: unknown[];
    };
    file.results.push({ _id: "broken", wpm: "fast" }, null);
    const store = memoryStore();

    const loaded = await readHistoryFile(store, JSON.stringify(file));

    expect(loaded).toEqual({ added: 4, known: 0, unreadable: 2 });
    expect(await store.getResults()).toHaveLength(4);
  });

  it.for(["", "hello", "[]", "null", '{"results":[]}', '{"type":"other"}'])(
    "refuses another file: %s",
    async (content) => {
      const store = memoryStore();
      await expect(readHistoryFile(store, content)).rejects.toThrow(
        "This isn't a history file",
      );
      expect(await store.getResults()).toEqual([]);
    },
  );
});
