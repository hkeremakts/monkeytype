import { contract } from "@monkeytype/contracts";
import { GetUserResponse } from "@monkeytype/contracts/users";
import { ConfigurationSchema } from "@monkeytype/schemas/configuration";
import {
  CompletedEvent,
  PostResultResponse,
  ResultMinified,
} from "@monkeytype/schemas/results";
import { UserTag } from "@monkeytype/schemas/users";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDefaultConfig } from "../../src/ts/constants/default-config";
import defaultResultFilters from "../../src/ts/constants/default-result-filters";
import { createLocalApi } from "../../src/ts/local-history/api";
import { HistoryStore } from "../../src/ts/local-history/store";
import {
  completedEvent,
  localResult,
  memoryStore,
} from "../__harness__/local-history";

describe("local history api", () => {
  let store: HistoryStore;
  let api: ReturnType<typeof createLocalApi>;

  beforeEach(() => {
    store = memoryStore();
    api = createLocalApi(async () => store);
  });

  /** The data of a successful answer. */
  async function dataOf<T>(
    response: Promise<{ status: number; body: { message: string; data?: T } }>,
  ): Promise<T> {
    const { status, body } = await response;
    expect(body).toMatchObject({ message: expect.any(String) });
    expect(status).toBe(200);
    return body.data as T;
  }
  async function getUser(): Promise<GetUserResponse["data"]> {
    return dataOf(api.users.get());
  }
  async function getResults(): Promise<ResultMinified[]> {
    return dataOf(api.results.get());
  }
  async function save(
    overrides: Partial<CompletedEvent> = {},
  ): Promise<PostResultResponse> {
    return dataOf(
      api.results.add({ body: { result: completedEvent(overrides) } }),
    );
  }
  async function createTag(tagName: string): Promise<UserTag> {
    return dataOf(api.users.createTag({ body: { tagName } }));
  }

  it("starts with a user without tests", async () => {
    const user = await getUser();

    expect(user).toMatchObject({
      completedTests: 0,
      startedTests: 0,
      streak: { length: 0 },
      testActivity: { testsByDays: [] },
      tags: [],
      resultFilterPresets: [],
    });
    expect(await getResults()).toEqual([]);
    expect(await dataOf(api.presets.get())).toEqual([]);
    expect(await dataOf(api.users.getCustomThemes())).toEqual([]);
  });

  it("answers in the form that the app expects from a server", async () => {
    await createTag("home_row");
    await save({ mode: "quote", mode2: "12", quoteLength: 1 });
    const { insertedId } = await save();

    for (const [schema, response] of [
      [contract.users.get.responses[200], await api.users.get()],
      [contract.results.get.responses[200], await api.results.get()],
      [
        contract.results.getById.responses[200],
        await api.results.getById({ params: { resultId: insertedId } }),
      ],
      [
        contract.results.add.responses[200],
        await api.results.add({ body: { result: completedEvent() } }),
      ],
    ] as const) {
      expect(schema.safeParse(response.body).error).toBeUndefined();
    }
    const configuration = await dataOf(api.configuration.get());
    expect(ConfigurationSchema.parse(configuration)).toEqual(configuration);
  });

  describe("results", () => {
    it("keeps a finished test", async () => {
      const timestamp = Date.now();
      const { insertedId } = await save({ wpm: 72, timestamp });

      const results = await getResults();
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        _id: insertedId,
        wpm: 72,
        timestamp,
        isPb: true,
        language: "english",
      });
      // like the server: only sent for one test
      expect(results[0]).not.toHaveProperty("chartData");

      const full = await dataOf(
        api.results.getById({ params: { resultId: insertedId } }),
      );
      expect(full.chartData).toEqual(completedEvent().chartData);

      const user = await getUser();
      expect(user.completedTests).toBe(1);
      expect(user.personalBests.time["15"]?.[0]?.wpm).toBe(72);
      expect(user.addedAt).toBe(timestamp);
    });

    it("lists the newest first", async () => {
      await save({ timestamp: 1 });
      await save({ timestamp: 3 });
      await save({ timestamp: 2 });

      expect((await getResults()).map((it) => it.timestamp)).toEqual([3, 2, 1]);
    });

    it("says whether a test is a personal best", async () => {
      expect(await save({ wpm: 50, timestamp: 1 })).toMatchObject({
        isPb: true,
      });
      expect(await save({ wpm: 40, timestamp: 2 })).toMatchObject({
        isPb: false,
      });
      expect(await save({ wpm: 60, timestamp: 3 })).toMatchObject({
        isPb: true,
      });
      expect(
        await save({ wpm: 90, timestamp: 4, stopOnLetter: true }),
      ).toMatchObject({ isPb: false });

      expect((await getResults()).map((it) => it.isPb ?? false)).toEqual([
        false,
        true,
        false,
        true,
      ]);
    });

    it("counts the streak", async () => {
      const yesterday = Date.now() - 24 * 60 * 60 * 1000;
      expect(await save({ timestamp: yesterday })).toMatchObject({ streak: 1 });
      expect(await save({ timestamp: Date.now() })).toMatchObject({
        streak: 2,
      });
      expect((await getUser()).streak).toMatchObject({ length: 2 });
    });

    it("marks a test without a chart, and can still list it", async () => {
      const { insertedId } = await save({ timestamp: 2 });
      const { keyConsistency: _, ...fromCsv } = localResult({ timestamp: 1 });
      await store.putResults([fromCsv], []);

      const response = await api.results.get();

      const schema = contract.results.get.responses[200];
      expect(schema.safeParse(response.body).error).toBeUndefined();
      const [withChart, without] = await getResults();
      expect(withChart?._id).toBe(insertedId);
      expect(withChart).not.toHaveProperty("chartData");
      // what the table takes as: there is no chart to open
      expect(without).toHaveProperty("chartData", "toolong");
    });

    it("doesn't find a test that isn't there", async () => {
      const response = await api.results.getById({
        params: { resultId: "nope" },
      });
      expect(response.status).toBe(400);
    });
  });

  describe("tags", () => {
    it("can be made, renamed and deleted", async () => {
      const tag = await createTag("home_row");
      const other = await createTag("other");
      await dataOf(
        api.users.editTag({ body: { tagId: tag._id, newName: "top_row" } }),
      );
      await dataOf(api.users.deleteTag({ params: { tagId: other._id } }));

      expect((await getUser()).tags).toEqual([
        {
          _id: tag._id,
          name: "top_row",
          personalBests: {
            time: {},
            words: {},
            quote: {},
            zen: {},
            custom: {},
          },
        },
      ]);
    });

    it("have their own personal bests", async () => {
      const tag = await createTag("tag");
      await save({ wpm: 80, timestamp: 1 });
      expect(
        await save({ wpm: 60, timestamp: 2, tags: [tag._id] }),
      ).toMatchObject({ isPb: false, tagPbs: [tag._id] });
      expect(
        await save({ wpm: 50, timestamp: 3, tags: [tag._id] }),
      ).toMatchObject({ tagPbs: [] });

      const [saved] = (await getUser()).tags ?? [];
      expect(saved?.personalBests.time["15"]?.[0]?.wpm).toBe(60);
    });

    it("can be changed on a saved test", async () => {
      const tag = await createTag("tag");
      const slow = await save({ wpm: 40, timestamp: 1 });
      const fast = await save({ wpm: 60, timestamp: 2, tags: [tag._id] });

      const tagged = await dataOf(
        api.results.updateTags({
          body: { resultId: slow.insertedId, tagIds: [tag._id] },
        }),
      );
      expect(tagged.tagPbs).toEqual([]);
      const untagged = await dataOf(
        api.results.updateTags({
          body: { resultId: fast.insertedId, tagIds: [] },
        }),
      );
      expect(untagged.tagPbs).toEqual([]);

      expect((await getResults()).map((it) => it.tags)).toEqual([
        [],
        [tag._id],
      ]);
      const [saved] = (await getUser()).tags ?? [];
      expect(saved?.personalBests.time["15"]?.[0]?.wpm).toBe(40);
      // the chart is still there
      const full = await dataOf(
        api.results.getById({ params: { resultId: slow.insertedId } }),
      );
      expect(full.chartData).toEqual(completedEvent().chartData);
    });

    it("can forget their personal bests", async () => {
      const tag = await createTag("tag");
      await save({ timestamp: Date.now() - 1000, tags: [tag._id] });
      await dataOf(
        api.users.deleteTagPersonalBest({ params: { tagId: tag._id } }),
      );
      expect((await getUser()).tags?.[0]?.personalBests.time).toEqual({});

      const next = await save({
        wpm: 30,
        timestamp: Date.now() + 1000,
        tags: [tag._id],
      });
      expect(next.tagPbs).toEqual([tag._id]);
    });
  });

  it("keeps presets", async () => {
    const config = { mode: "words" as const };
    const { presetId } = await dataOf(
      api.presets.add({ body: { name: "my_preset", config } }),
    );
    const other = await dataOf(
      api.presets.add({ body: { name: "other", config } }),
    );
    await dataOf(api.presets.delete({ params: { presetId: other.presetId } }));
    // without a config it's only renamed
    await dataOf(api.presets.save({ body: { _id: presetId, name: "new" } }));
    expect(await dataOf(api.presets.get())).toEqual([
      { _id: presetId, name: "new", config },
    ]);

    await dataOf(
      api.presets.save({
        body: {
          _id: presetId,
          name: "new",
          config: { mode: "time" },
          settingGroups: ["test"],
        },
      }),
    );
    expect(await dataOf(api.presets.get())).toEqual([
      {
        _id: presetId,
        name: "new",
        config: { mode: "time" },
        settingGroups: ["test"],
      },
    ]);
  });

  it("keeps custom themes", async () => {
    const colors = getDefaultConfig().customThemeColors;
    const { _id } = await dataOf(
      api.users.addCustomTheme({ body: { name: "mine", colors } }),
    );
    const other = await dataOf(
      api.users.addCustomTheme({ body: { name: "other", colors } }),
    );
    await dataOf(api.users.deleteCustomTheme({ body: { themeId: other._id } }));
    await dataOf(
      api.users.editCustomTheme({
        body: { themeId: _id, theme: { name: "new", colors } },
      }),
    );

    expect(await dataOf(api.users.getCustomThemes())).toEqual([
      { _id, name: "new", colors },
    ]);
  });

  it("keeps filter presets", async () => {
    const id = await dataOf(
      api.users.addResultFilterPreset({
        body: { ...defaultResultFilters, name: "mine" },
      }),
    );
    expect((await getUser()).resultFilterPresets).toEqual([
      { ...defaultResultFilters, _id: id, name: "mine" },
    ]);

    await dataOf(
      api.users.removeResultFilterPreset({ params: { presetId: id } }),
    );
    expect((await getUser()).resultFilterPresets).toEqual([]);
  });

  it("keeps favorite quotes", async () => {
    const add = async (quoteId: string): Promise<unknown> =>
      dataOf(
        api.users.addQuoteToFavorites({
          body: { language: "turkish", quoteId },
        }),
      );
    await add("4");
    await add("4");
    await add("7");
    await dataOf(
      api.users.removeQuoteFromFavorites({
        body: { language: "turkish", quoteId: "4" },
      }),
    );

    expect((await getUser()).favoriteQuotes).toEqual({ turkish: ["7"] });
  });

  it("says so when something to change isn't there", async () => {
    const responses = [
      api.users.editTag({ body: { tagId: "nope", newName: "a" } }),
      api.presets.save({ body: { _id: "nope", name: "a" } }),
      api.results.updateTags({ body: { resultId: "nope", tagIds: [] } }),
    ];
    for (const response of responses) {
      expect((await response).status).toBe(400);
    }
  });

  it("answers with an error when the browser can't save", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    store.putResults = async () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceeded");
    };

    const response = await api.results.add({
      body: { result: completedEvent() },
    });

    expect(response.status).toBe(500);
    expect(response.body.message).toContain("The quota has been exceeded.");
  });
});
