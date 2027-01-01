// What monkeytype's server keeps up to date with every test. Here it's worked
// out from the saved tests each time, so it's also right after loading a file.

import { getFunbox } from "@monkeytype/funbox";
import { PersonalBest, PersonalBests } from "@monkeytype/schemas/shared";
import { TestActivity, UserStreak } from "@monkeytype/schemas/users";
import { MILLISECONDS_IN_DAY } from "@monkeytype/util/date-and-time";

import { LocalResult } from "./store";

function canBePb(result: LocalResult): boolean {
  return (
    result.mode !== "quote" &&
    result.bailedOut !== true &&
    (result.stopOnLetter !== true || result.acc === 100) &&
    getFunbox(result.funbox ?? []).every((it) => it.canGetPb)
  );
}

function toPersonalBest(result: LocalResult): PersonalBest {
  return {
    acc: result.acc,
    consistency: result.consistency,
    difficulty: result.difficulty ?? "normal",
    lazyMode: result.lazyMode ?? false,
    language: result.language ?? "english",
    punctuation: result.punctuation ?? false,
    numbers: result.numbers ?? false,
    raw: result.rawWpm,
    wpm: result.wpm,
    timestamp: result.timestamp,
  };
}

function isSameKind(a: PersonalBest, b: PersonalBest): boolean {
  return (
    a.difficulty === b.difficulty &&
    a.lazyMode === b.lazyMode &&
    a.language === b.language &&
    a.punctuation === b.punctuation &&
    a.numbers === b.numbers
  );
}

export function getPersonalBests(results: LocalResult[]): {
  personalBests: PersonalBests;
  /** results that were the best when they were typed */
  pbIds: Set<string>;
  /** results that are the best now */
  bestIds: Set<string>;
} {
  const personalBests: PersonalBests = {
    time: {},
    words: {},
    quote: {},
    zen: {},
    custom: {},
  };
  const pbIds = new Set<string>();
  const holders = new Map<PersonalBest, string>();

  const inOrder = results
    .filter(canBePb)
    .sort((a, b) => a.timestamp - b.timestamp);
  for (const result of inOrder) {
    const byMode2 = personalBests[result.mode] as Record<
      string,
      PersonalBest[]
    >;
    const list = (byMode2[result.mode2] ??= []);
    const pb = toPersonalBest(result);
    const index = list.findIndex((it) => isSameKind(it, pb));
    const previous = list[index];
    if (previous === undefined) {
      list.push(pb);
    } else if (pb.wpm > previous.wpm) {
      list[index] = pb;
      holders.delete(previous);
    } else {
      continue;
    }
    holders.set(pb, result._id);
    pbIds.add(result._id);
  }

  return { personalBests, pbIds, bestIds: new Set(holders.values()) };
}

export function getTypingStats(results: LocalResult[]): {
  completedTests: number;
  startedTests: number;
  timeTyping: number;
} {
  const stats = { completedTests: 0, startedTests: 0, timeTyping: 0 };
  for (const result of results) {
    stats.completedTests += 1;
    stats.startedTests += (result.restartCount ?? 0) + 1;
    stats.timeTyping +=
      result.testDuration +
      (result.incompleteTestSeconds ?? 0) -
      (result.afkDuration ?? 0);
  }
  return stats;
}

/** Counts days from midnight to midnight where the browser is. */
function toLocalDay(timestamp: number): number {
  const offset = new Date(timestamp).getTimezoneOffset() * 60 * 1000;
  return Math.floor((timestamp - offset) / MILLISECONDS_IN_DAY);
}

export function getStreak(results: LocalResult[]): UserStreak {
  const timestamps = results.map((it) => it.timestamp).sort((a, b) => a - b);
  const lastResultTimestamp = timestamps.at(-1);
  if (lastResultTimestamp === undefined) {
    return { lastResultTimestamp: 0, length: 0, maxLength: 0 };
  }

  let length = 0;
  let maxLength = 0;
  let previousDay: number | undefined;
  for (const day of timestamps.map(toLocalDay)) {
    if (day === previousDay) continue;
    length = previousDay === day - 1 ? length + 1 : 1;
    maxLength = Math.max(maxLength, length);
    previousDay = day;
  }

  const isLost = toLocalDay(lastResultTimestamp) < toLocalDay(Date.now()) - 1;
  return { lastResultTimestamp, length: isLost ? 0 : length, maxLength };
}

/** Every day from the first test to the last one, in utc like the calendar. */
export function getTestActivity(results: LocalResult[]): TestActivity {
  const days = results.map((it) =>
    Math.floor(it.timestamp / MILLISECONDS_IN_DAY),
  );
  if (days.length === 0) return { testsByDays: [], lastDay: Date.now() };

  // not Math.min(...days): too many arguments with a long history
  const first = days.reduce((a, b) => Math.min(a, b));
  const last = days.reduce((a, b) => Math.max(a, b));
  const testsByDays = new Array<number>(last - first + 1).fill(0);
  for (const day of days) {
    testsByDays[day - first] = (testsByDays[day - first] ?? 0) + 1;
  }
  return { testsByDays, lastDay: last * MILLISECONDS_IN_DAY };
}
