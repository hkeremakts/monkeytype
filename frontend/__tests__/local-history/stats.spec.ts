import { PersonalBestsSchema } from "@monkeytype/schemas/shared";
import { TestActivitySchema } from "@monkeytype/schemas/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getPersonalBests,
  getStreak,
  getTestActivity,
  getTypingStats,
} from "../../src/ts/local-history/stats";
import { LocalResult } from "../../src/ts/local-history/store";
import { localResult } from "../__harness__/local-history";

const HOUR = 60 * 60 * 1000;

describe("local history stats", () => {
  describe("personal bests", () => {
    it("keeps the fastest test of each kind", () => {
      const first = localResult({ wpm: 50, timestamp: 1 });
      const slower = localResult({ wpm: 40, timestamp: 2 });
      const faster = localResult({ wpm: 70, rawWpm: 75, timestamp: 3 });
      const turkish = localResult({
        wpm: 30,
        language: "turkish",
        timestamp: 4,
      });
      const longer = localResult({ wpm: 45, mode2: "60", timestamp: 5 });

      // not in the order they were typed
      const { personalBests, pbIds, bestIds } = getPersonalBests([
        longer,
        faster,
        first,
        turkish,
        slower,
      ]);

      expect(personalBests.time["15"]).toEqual([
        expect.objectContaining({
          wpm: 70,
          raw: 75,
          language: "english",
          difficulty: "normal",
          timestamp: 3,
        }),
        expect.objectContaining({ wpm: 30, language: "turkish" }),
      ]);
      expect(personalBests.time["60"]).toHaveLength(1);
      expect(() => PersonalBestsSchema.parse(personalBests)).not.toThrow();
      expect(pbIds).toEqual(
        new Set([first._id, faster._id, turkish._id, longer._id]),
      );
      expect(bestIds).toEqual(new Set([faster._id, turkish._id, longer._id]));
    });

    it.for([
      { punctuation: true },
      { numbers: true },
      { lazyMode: true },
      { difficulty: "expert" as const },
    ])("has separate bests for %o", (setting) => {
      const plain = localResult({ wpm: 70, timestamp: 1 });
      const other = localResult({ wpm: 50, timestamp: 2, ...setting });

      const { personalBests, pbIds } = getPersonalBests([plain, other]);

      expect(pbIds).toEqual(new Set([plain._id, other._id]));
      expect(personalBests.time["15"]?.[1]).toMatchObject({
        wpm: 50,
        ...setting,
      });
    });

    it.for<[string, Partial<LocalResult>]>([
      ["a quote", { mode: "quote", mode2: "12" }],
      ["a test that was stopped early", { bailedOut: true }],
      ["a funbox that makes it easier", { funbox: ["58008"] }],
      ["stop on letter with mistakes", { stopOnLetter: true }],
    ])("doesn't count %s", ([, overrides]) => {
      const { personalBests, pbIds } = getPersonalBests([
        localResult(overrides),
      ]);

      expect(pbIds.size).toBe(0);
      expect(personalBests.time).toEqual({});
      expect(personalBests.quote).toEqual({});
    });

    it("counts stop on letter without mistakes", () => {
      const result = localResult({ stopOnLetter: true, acc: 100 });
      expect(getPersonalBests([result]).pbIds).toEqual(new Set([result._id]));
    });
  });

  it("adds up the tests and the time", () => {
    const stats = getTypingStats([
      localResult(),
      localResult({
        testDuration: 30,
        restartCount: 2,
        incompleteTestSeconds: 7,
        afkDuration: 1,
      }),
    ]);

    expect(stats).toEqual({
      completedTests: 2,
      startedTests: 4,
      timeTyping: 51,
    });
  });

  describe("streak", () => {
    // in the browser's timezone: a day ends at midnight there
    const day = (offset: number, hour = 12): number =>
      new Date(2026, 5, 15 + offset, hour).getTime();
    const on = (...days: [offset: number, hour?: number][]): LocalResult[] =>
      days.map(([offset, hour]) =>
        localResult({ timestamp: day(offset, hour) }),
      );

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(day(0, 15));
    });
    afterEach(() => vi.useRealTimers());

    it("is empty without tests", () => {
      expect(getStreak([])).toEqual({
        lastResultTimestamp: 0,
        length: 0,
        maxLength: 0,
      });
    });

    it("counts the days in a row up to today", () => {
      const results = on([-9], [-2, 0], [-2, 23], [-1, 1], [0, 0]);
      expect(getStreak(results)).toEqual({
        lastResultTimestamp: day(0, 0),
        length: 3,
        maxLength: 3,
      });
    });

    it("isn't lost before today is over", () => {
      expect(getStreak(on([-2], [-1]))).toMatchObject({ length: 2 });
    });

    it("is lost after a day without a test, the longest stays", () => {
      expect(getStreak(on([-7], [-6], [-5], [-4], [-2]))).toMatchObject({
        length: 0,
        maxLength: 4,
      });
    });
  });

  describe("activity", () => {
    it("has the tests of every day, in utc", () => {
      const start = Date.UTC(2025, 11, 31);
      const activity = getTestActivity([
        localResult({ timestamp: start + 72 * HOUR }),
        localResult({ timestamp: start + 23 * HOUR }),
        localResult({ timestamp: start }),
      ]);

      expect(activity).toEqual({
        testsByDays: [2, 0, 0, 1],
        lastDay: start + 72 * HOUR,
      });
      expect(() => TestActivitySchema.parse(activity)).not.toThrow();
    });

    it("starts empty, so the first test can be added to it", () => {
      expect(getTestActivity([]).testsByDays).toEqual([]);
    });
  });
});
