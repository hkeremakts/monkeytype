import { CompletedEvent } from "@monkeytype/schemas/results";

import {
  ChartEntry,
  emptyLibrary,
  HistoryStore,
  LocalResult,
} from "../../src/ts/local-history/store";

/** The browser's database in memory: copies what goes in and out, like it. */
export function memoryStore(): HistoryStore {
  const results = new Map<string, LocalResult>();
  const charts = new Map<string, ChartEntry>();
  const library = emptyLibrary();

  return {
    getResults: async () => structuredClone([...results.values()]),
    getCharts: async () => structuredClone([...charts.values()]),
    getChartIds: async () => [...charts.keys()],
    getChart: async (id) => structuredClone(charts.get(id)),
    putResults: async (newResults, newCharts) => {
      for (const it of structuredClone(newResults)) results.set(it._id, it);
      for (const it of structuredClone(newCharts)) charts.set(it._id, it);
    },
    getLibrary: async () => structuredClone(library),
    updateLibrary: async (change) => change(library),
  };
}

let count = 0;

/** A saved test: 15 seconds of english at 60 wpm, unless told otherwise. */
export function localResult(overrides: Partial<LocalResult> = {}): LocalResult {
  return {
    _id: `result${++count}`,
    wpm: 60,
    rawWpm: 65,
    charStats: [75, 2, 0, 0],
    acc: 97,
    mode: "time",
    mode2: "15",
    timestamp: Date.UTC(2026, 5, 15, 12),
    testDuration: 15,
    consistency: 80,
    keyConsistency: 60,
    language: "english",
    ...overrides,
  };
}

/** A test as the app sends it to be saved. */
export function completedEvent(
  overrides: Partial<CompletedEvent> = {},
): CompletedEvent {
  return {
    wpm: 60,
    rawWpm: 65,
    charStats: [75, 2, 0, 0],
    charTotal: 77,
    acc: 97,
    mode: "time",
    mode2: "15",
    quoteLength: -1,
    timestamp: Date.UTC(2026, 5, 15, 12),
    testDuration: 15,
    consistency: 80,
    keyConsistency: 60,
    wpmConsistency: 90,
    chartData: { wpm: [60, 61], burst: [70, 72], err: [0, 1] },
    uid: "local",
    restartCount: 0,
    incompleteTestSeconds: 0,
    incompleteTests: [],
    afkDuration: 0,
    tags: [],
    bailedOut: false,
    blindMode: false,
    lazyMode: false,
    funbox: [],
    language: "english",
    difficulty: "normal",
    numbers: false,
    punctuation: false,
    stopOnLetter: false,
    hash: "hash",
    keyOverlap: 0,
    lastKeyToEnd: 0,
    startToFirstKey: 0,
    ...overrides,
  };
}
