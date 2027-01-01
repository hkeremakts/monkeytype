import { Result } from "@monkeytype/schemas/results";
import { Mode } from "@monkeytype/schemas/shared";
import { describe, expect, it, vi } from "vitest";

import { getDefaultConfig } from "../../src/ts/constants/default-config";
import defaultResultFilters from "../../src/ts/constants/default-result-filters";
import { createLocalApi } from "../../src/ts/local-history/api";
import {
  readHistoryFile,
  toHistoryFile,
} from "../../src/ts/local-history/file";
import { HistoryStore } from "../../src/ts/local-history/store";
import { downloadResultsCSV } from "../../src/ts/utils/misc";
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

  describe("monkeytype's results.csv", () => {
    const header =
      "_id,isPb,wpm,acc,rawWpm,consistency,charStats,mode,mode2,quoteLength,restartCount,testDuration,afkDuration,incompleteTestSeconds,punctuation,numbers,language,funbox,difficulty,lazyMode,blindMode,bailedOut,tags,timestamp";
    const row =
      "aaa,true,80.4,96.5,82,75.25,201;1;0;2,time,30,-1,2,30.03,1,5.5,false,true,turkish,,expert,false,false,false,,1700000000000";

    it("is loaded", async () => {
      const store = memoryStore();

      const loaded = await readHistoryFile(store, `${header}\n${row}`);

      expect(loaded).toEqual({ added: 1, known: 0, unreadable: 0 });
      expect(await store.getResults()).toEqual([
        {
          _id: "aaa",
          wpm: 80.4,
          acc: 96.5,
          rawWpm: 82,
          consistency: 75.25,
          charStats: [201, 1, 0, 2],
          mode: "time",
          mode2: "30",
          restartCount: 2,
          testDuration: 30.03,
          afkDuration: 1,
          incompleteTestSeconds: 5.5,
          punctuation: false,
          numbers: true,
          language: "turkish",
          funbox: [],
          difficulty: "expert",
          lazyMode: false,
          blindMode: false,
          bailedOut: false,
          tags: [],
          timestamp: 1700000000000,
        },
      ]);
    });

    it("can have several funboxes, tags and quotes", async () => {
      const store = memoryStore();
      const quote =
        "bbb,false,50,95,50,70,201;1;0;2,quote,123,1,0,30,0,0,false,false,english,mirror,wikipedia,normal,false,false,false,tag1;tag2,1700000001000";

      await readHistoryFile(store, `${header}\r\n${quote}\r\n`);

      expect(await store.getResults()).toEqual([
        expect.objectContaining({
          mode: "quote",
          mode2: "123",
          quoteLength: 1,
          funbox: ["mirror", "wikipedia"],
          tags: ["tag1", "tag2"],
          difficulty: "normal",
          timestamp: 1700000001000,
        }),
      ]);
    });

    it("can be loaded again, and with lines that can't be read", async () => {
      const store = memoryStore();
      await readHistoryFile(store, `${header}\n${row}`);

      const loaded = await readHistoryFile(
        store,
        `${header}\n${row}\nccc,false,fast\n${row.replace("turkish", "klingonish")}`,
      );

      expect(loaded).toEqual({ added: 0, known: 1, unreadable: 2 });
      expect(await store.getResults()).toHaveLength(1);
    });

    it("loads what this site exports itself", async () => {
      const store = await filledStore();
      const api = createLocalApi(async () => store);
      const response = await api.results.get();
      if (response.status !== 200) throw new Error("no results");
      const files: Blob[] = [];
      vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
        files.push(blob as Blob);
        return "";
      });
      await downloadResultsCSV(response.body.data as Result<Mode>[]);
      const other = memoryStore();

      const loaded = await readHistoryFile(
        other,
        (await files[0]?.text()) ?? "",
      );

      expect(loaded).toEqual({ added: 4, known: 0, unreadable: 0 });
    });
  });

  it.for([
    "",
    "hello",
    "[]",
    "null",
    '{"results":[]}',
    '{"type":"other"}',
    "a,b\n1,2",
  ])("refuses another file: %s", async (content) => {
    const store = memoryStore();
    await expect(readHistoryFile(store, content)).rejects.toThrow(
      "This isn't a history file",
    );
    expect(await store.getResults()).toEqual([]);
  });
});
