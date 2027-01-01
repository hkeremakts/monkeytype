import { PresetSchema } from "@monkeytype/schemas/presets";
import { ResultSchema } from "@monkeytype/schemas/results";
import {
  CustomThemeSchema,
  FavoriteQuotesSchema,
  ResultFiltersSchema,
  UserTagSchema,
} from "@monkeytype/schemas/users";
import { z } from "zod";

export const LocalResultSchema = ResultSchema.omit({
  uid: true,
  name: true,
  isPb: true,
  chartData: true,
}).extend({
  /** missing in tests from monkeytype's results.csv */
  keyConsistency: ResultSchema.shape.keyConsistency.optional(),
  /** decides whether it can be a personal best, which isn't saved */
  stopOnLetter: z.literal(true).optional(),
});
/** A finished test. */
export type LocalResult = z.infer<typeof LocalResultSchema>;

export const ChartEntrySchema = ResultSchema.pick({
  _id: true,
  chartData: true,
});
/** The chart of a test: apart from it, as only one is shown at a time. */
export type ChartEntry = z.infer<typeof ChartEntrySchema>;

export const LocalTagSchema = UserTagSchema.omit({
  personalBests: true,
}).extend({ pbsClearedAt: z.number().optional() });
export type LocalTag = z.infer<typeof LocalTagSchema>;

export const LibrarySchema = z.object({
  tags: z.array(LocalTagSchema),
  presets: z.array(PresetSchema),
  customThemes: z.array(CustomThemeSchema),
  filterPresets: z.array(ResultFiltersSchema),
  favoriteQuotes: FavoriteQuotesSchema,
});
/** What was made to go with the tests. */
export type Library = z.infer<typeof LibrarySchema>;

export function emptyLibrary(): Library {
  return {
    tags: [],
    presets: [],
    customThemes: [],
    filterPresets: [],
    favoriteQuotes: {},
  };
}

/** Where the history is kept: the browser's database, or memory in tests. */
export type HistoryStore = {
  getResults: () => Promise<LocalResult[]>;
  getCharts: () => Promise<ChartEntry[]>;
  /** The ids of the results with a chart. */
  getChartIds: () => Promise<string[]>;
  getChart: (resultId: string) => Promise<ChartEntry | undefined>;
  /** Adds the results with their charts, or replaces those with the same id. */
  putResults: (results: LocalResult[], charts: ChartEntry[]) => Promise<void>;
  getLibrary: () => Promise<Library>;
  updateLibrary: (change: (library: Library) => void) => Promise<void>;
};
