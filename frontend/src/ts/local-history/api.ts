import {
  AddPresetRequest,
  DeletePresetsParams,
} from "@monkeytype/contracts/presets";
import {
  AddResultRequestSchema,
  GetResultByIdPath,
  UpdateResultTagsRequest,
} from "@monkeytype/contracts/results";
import {
  AddCustomThemeRequest,
  AddFavoriteQuoteRequestSchema,
  AddResultFilterPresetRequest,
  AddTagRequest,
  DeleteCustomThemeRequest,
  EditCustomThemeRequst,
  EditTagRequest,
  GetUserResponse,
  RemoveFavoriteQuoteRequestSchema,
  RemoveResultFilterPresetPathParams,
  TagIdPathParams,
} from "@monkeytype/contracts/users";
import { Configuration } from "@monkeytype/schemas/configuration";
import { EditPresetRequest, Preset } from "@monkeytype/schemas/presets";
import {
  PostResultResponse,
  Result,
  ResultMinified,
} from "@monkeytype/schemas/results";
import { Mode } from "@monkeytype/schemas/shared";
import { CustomTheme, UserTag } from "@monkeytype/schemas/users";
import { z } from "zod";

import { configuration } from "./configuration";
import {
  getPersonalBests,
  getStreak,
  getTestActivity,
  getTypingStats,
} from "./stats";
import {
  ChartEntrySchema,
  HistoryStore,
  LocalResult,
  LocalResultSchema,
  LocalTag,
} from "./store";

/** The app shows a history only to a signed in user: whoever uses the browser. */
export const localUser = {
  uid: "local",
  name: "local",
  email: "local@localhost.invalid",
};

type Answer<T> =
  | { status: 200; body: { message: string; data: T }; headers: Headers }
  | { status: 400; body: { message: string }; headers: Headers }
  | {
      status: 500;
      body: { message: string; errorId: string };
      headers: Headers;
    };

class NotFoundError extends Error {}

/** Like a server: a problem is an answer, not an exception. */
async function answer<T>(run: () => Promise<T>): Promise<Answer<T>> {
  const headers = new Headers();
  try {
    return { status: 200, body: { message: "ok", data: await run() }, headers };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (e instanceof NotFoundError) {
      return { status: 400, body: { message }, headers };
    }
    console.error(e);
    return {
      status: 500,
      body: {
        message: `The browser's storage didn't work: ${message}`,
        errorId: "local",
      },
      headers,
    };
  }
}

function find<T extends { _id: string }>(list: T[], id: string): T {
  const item = list.find((it) => it._id === id);
  if (item === undefined) throw new NotFoundError(`${id} isn't saved`);
  return item;
}

function remove(list: { _id: string }[], id: string): void {
  const index = list.findIndex((it) => it._id === id);
  if (index !== -1) list.splice(index, 1);
}

function newId(): string {
  return crypto.randomUUID().replaceAll("-", "");
}

function getTagPersonalBests(
  tag: LocalTag,
  results: LocalResult[],
): ReturnType<typeof getPersonalBests> {
  return getPersonalBests(
    results.filter(
      (it) =>
        it.tags?.includes(tag._id) && it.timestamp > (tag.pbsClearedAt ?? 0),
    ),
  );
}

/**
 * Answers the app's requests about the user and the tests from a store in the
 * browser, the way monkeytype's server does.
 */
// oxlint-disable-next-line typescript/explicit-function-return-type
export function createLocalApi(getStore: () => Promise<HistoryStore>) {
  return {
    configuration: {
      get: async () => answer<Configuration>(async () => configuration),
    },

    configs: {
      // the app has already saved them in the browser
      save: async () => answer(async () => undefined),
      delete: async () => answer(async () => undefined),
    },

    results: {
      get: async () =>
        answer<ResultMinified[]>(async () => {
          const store = await getStore();
          const [results, chartIds] = await Promise.all([
            store.getResults(),
            store.getChartIds(),
          ]);
          const withChart = new Set(chartIds);
          const { pbIds } = getPersonalBests(results);
          return results
            .sort((a, b) => b.timestamp - a.timestamp)
            .map((it) => ({
              ...it,
              keyConsistency: it.keyConsistency ?? 0,
              uid: localUser.uid,
              isPb: pbIds.has(it._id),
              // the table offers no chart then
              ...(!withChart.has(it._id) && { chartData: "toolong" }),
            }));
        }),

      getById: async ({ params }: { params: GetResultByIdPath }) =>
        answer<Result<Mode>>(async () => {
          const store = await getStore();
          const [results, chart] = await Promise.all([
            store.getResults(),
            store.getChart(params.resultId),
          ]);
          const result = find(results, params.resultId);
          return {
            ...result,
            keyConsistency: result.keyConsistency ?? 0,
            ...localUser,
            chartData: chart?.chartData ?? "toolong",
          };
        }),

      add: async ({ body }: { body: z.input<typeof AddResultRequestSchema> }) =>
        answer<PostResultResponse>(async () => {
          const store = await getStore();
          const _id = newId();
          const { quoteLength, stopOnLetter, chartData, ...event } =
            body.result;
          // takes what is kept from the event
          const result = LocalResultSchema.parse({
            ...event,
            _id,
            ...(event.mode === "quote" && { quoteLength }),
            ...(stopOnLetter && { stopOnLetter }),
          });
          await store.putResults(
            [result],
            [ChartEntrySchema.parse({ _id, chartData })],
          );

          const [results, { tags }] = await Promise.all([
            store.getResults(),
            store.getLibrary(),
          ]);
          return {
            insertedId: _id,
            isPb: getPersonalBests(results).pbIds.has(_id),
            tagPbs: tags
              .filter((it) => getTagPersonalBests(it, results).pbIds.has(_id))
              .map((it) => it._id),
            streak: getStreak(results).length,
            xp: 0,
            dailyXpBonus: false,
            xpBreakdown: {},
          };
        }),

      updateTags: async ({ body }: { body: UpdateResultTagsRequest }) =>
        answer<{ tagPbs: string[] }>(async () => {
          const store = await getStore();
          const results = await store.getResults();
          const result = find(results, body.resultId);
          result.tags = body.tagIds;
          await store.putResults([result], []);

          const { tags } = await store.getLibrary();
          return {
            tagPbs: tags
              .filter((it) =>
                getTagPersonalBests(it, results).bestIds.has(result._id),
              )
              .map((it) => it._id),
          };
        }),
    },

    users: {
      get: async () =>
        answer<GetUserResponse["data"]>(async () => {
          const store = await getStore();
          const [results, library] = await Promise.all([
            store.getResults(),
            store.getLibrary(),
          ]);
          return {
            ...localUser,
            addedAt: results.reduce(
              (first, it) => Math.min(first, it.timestamp),
              Date.now(),
            ),
            verified: true,
            isPremium: true,
            inboxUnreadSize: 0,
            allTimeLbs: { time: {} },
            ...getTypingStats(results),
            personalBests: getPersonalBests(results).personalBests,
            streak: getStreak(results),
            testActivity: getTestActivity(results),
            tags: library.tags.map((it): UserTag => ({
              _id: it._id,
              name: it.name,
              personalBests: getTagPersonalBests(it, results).personalBests,
            })),
            resultFilterPresets: library.filterPresets,
            favoriteQuotes: library.favoriteQuotes,
          };
        }),

      // the user above already has every year
      getTestActivity: async () => answer(async () => ({})),

      createTag: async ({ body }: { body: AddTagRequest }) =>
        answer<UserTag>(async () => {
          const tag = { _id: newId(), name: body.tagName };
          await (await getStore()).updateLibrary((it) => it.tags.push(tag));
          return { ...tag, personalBests: getPersonalBests([]).personalBests };
        }),
      editTag: async ({ body }: { body: EditTagRequest }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ tags }) => {
            find(tags, body.tagId).name = body.newName;
          }),
        ),
      deleteTag: async ({ params }: { params: TagIdPathParams }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ tags }) =>
            remove(tags, params.tagId),
          ),
        ),
      deleteTagPersonalBest: async ({ params }: { params: TagIdPathParams }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ tags }) => {
            find(tags, params.tagId).pbsClearedAt = Date.now();
          }),
        ),

      getCustomThemes: async () =>
        answer<CustomTheme[]>(
          async () => (await (await getStore()).getLibrary()).customThemes,
        ),
      addCustomTheme: async ({ body }: { body: AddCustomThemeRequest }) =>
        answer<{ _id: string; name: string }>(async () => {
          const theme = { _id: newId(), ...body };
          await (
            await getStore()
          ).updateLibrary((it) => it.customThemes.push(theme));
          return { _id: theme._id, name: theme.name };
        }),
      editCustomTheme: async ({ body }: { body: EditCustomThemeRequst }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ customThemes }) => {
            Object.assign(find(customThemes, body.themeId), body.theme);
          }),
        ),
      deleteCustomTheme: async ({ body }: { body: DeleteCustomThemeRequest }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ customThemes }) =>
            remove(customThemes, body.themeId),
          ),
        ),

      addResultFilterPreset: async ({
        body,
      }: {
        body: AddResultFilterPresetRequest;
      }) =>
        answer<string>(async () => {
          const _id = newId();
          await (
            await getStore()
          ).updateLibrary((it) => it.filterPresets.push({ ...body, _id }));
          return _id;
        }),
      removeResultFilterPreset: async ({
        params,
      }: {
        params: RemoveResultFilterPresetPathParams;
      }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ filterPresets }) =>
            remove(filterPresets, params.presetId),
          ),
        ),

      addQuoteToFavorites: async ({
        body,
      }: {
        body: z.input<typeof AddFavoriteQuoteRequestSchema>;
      }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ favoriteQuotes }) => {
            const ids = (favoriteQuotes[body.language] ??= []);
            const id = String(body.quoteId);
            if (!ids.includes(id)) ids.push(id);
          }),
        ),
      removeQuoteFromFavorites: async ({
        body,
      }: {
        body: z.input<typeof RemoveFavoriteQuoteRequestSchema>;
      }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ favoriteQuotes }) => {
            favoriteQuotes[body.language] = favoriteQuotes[
              body.language
            ]?.filter((it) => it !== String(body.quoteId));
          }),
        ),
    },

    presets: {
      get: async () =>
        answer<Preset[]>(
          async () => (await (await getStore()).getLibrary()).presets,
        ),
      add: async ({ body }: { body: AddPresetRequest }) =>
        answer<{ presetId: string }>(async () => {
          const presetId = newId();
          await (
            await getStore()
          ).updateLibrary((it) => it.presets.push({ _id: presetId, ...body }));
          return { presetId };
        }),
      save: async ({ body }: { body: EditPresetRequest }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ presets }) => {
            Object.assign(find(presets, body._id), body);
          }),
        ),
      delete: async ({ params }: { params: DeletePresetsParams }) =>
        answer(async () =>
          (await getStore()).updateLibrary(({ presets }) =>
            remove(presets, params.presetId),
          ),
        ),
    },
  };
}
