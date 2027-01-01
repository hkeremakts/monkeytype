// The history as a file, to keep it or to take it to another browser.

import { FavoriteQuotes } from "@monkeytype/schemas/users";
import { z, ZodTypeDef } from "zod";

import { parseResultsCsv } from "./csv";
import {
  ChartEntry,
  ChartEntrySchema,
  HistoryStore,
  LibrarySchema,
  LocalResult,
  LocalResultSchema,
} from "./store";

const FILE_TYPE = "typing-history";

// entries are checked one by one: a broken one doesn't lose the others
const HistoryFileSchema = z.object({
  type: z.literal(FILE_TYPE),
  version: z.literal(1),
  results: z.array(z.unknown()),
  charts: z.array(z.unknown()),
  library: z.record(z.unknown()),
});
type HistoryFile = z.infer<typeof HistoryFileSchema>;

export async function toHistoryFile(store: HistoryStore): Promise<string> {
  const [results, charts, library] = await Promise.all([
    store.getResults(),
    store.getCharts(),
    store.getLibrary(),
  ]);
  const file: HistoryFile = {
    type: FILE_TYPE,
    version: 1,
    results,
    charts,
    library,
  };
  return JSON.stringify(file);
}

function parseFile(content: string): HistoryFile {
  const results = parseResultsCsv(content);
  if (results !== undefined) {
    return { type: FILE_TYPE, version: 1, results, charts: [], library: {} };
  }
  try {
    return HistoryFileSchema.parse(JSON.parse(content));
  } catch (e) {
    throw new Error("This isn't a history file", { cause: e });
  }
}

function readable<T>(
  entries: unknown,
  schema: z.ZodType<T, ZodTypeDef, unknown>,
): T[] {
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry) => {
    const parsed = schema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Adds the entries that aren't in the list yet. */
function addNew<T extends { _id: string }>(list: T[], entries: T[]): void {
  const known = new Set(list.map((it) => it._id));
  list.push(...entries.filter((it) => !known.has(it._id)));
}

function addFavorites(to: FavoriteQuotes, from: FavoriteQuotes): void {
  for (const language of Object.keys(from) as (keyof FavoriteQuotes)[]) {
    to[language] = [
      ...new Set([...(to[language] ?? []), ...(from[language] ?? [])]),
    ];
  }
}

/**
 * Adds what is in the file to the store; what the store has already stays.
 * Takes files from `toHistoryFile` and monkeytype's results.csv.
 */
export async function readHistoryFile(
  store: HistoryStore,
  content: string,
): Promise<{ added: number; known: number; unreadable: number }> {
  const file = parseFile(content);

  const known = new Set((await store.getResults()).map((it) => it._id));
  const results: LocalResult[] = readable(file.results, LocalResultSchema);
  const added = results.filter((it) => !known.has(it._id));
  const addedIds = new Set(added.map((it) => it._id));
  const charts: ChartEntry[] = readable(file.charts, ChartEntrySchema).filter(
    (it) => addedIds.has(it._id),
  );
  await store.putResults(added, charts);

  const { shape } = LibrarySchema;
  const saved = file.library;
  const favorites = shape.favoriteQuotes.safeParse(saved["favoriteQuotes"]);
  await store.updateLibrary((library) => {
    addNew(library.tags, readable(saved["tags"], shape.tags.element));
    addNew(library.presets, readable(saved["presets"], shape.presets.element));
    addNew(
      library.customThemes,
      readable(saved["customThemes"], shape.customThemes.element),
    );
    addNew(
      library.filterPresets,
      readable(saved["filterPresets"], shape.filterPresets.element),
    );
    if (favorites.success) {
      addFavorites(library.favoriteQuotes, favorites.data);
    }
  });

  return {
    added: added.length,
    known: results.length - added.length,
    unreadable: file.results.length - results.length,
  };
}
