import { describe, expect, it } from "vitest";

import { KeymapStyle } from "@monkeytype/schemas/configs";
import { LayoutObject } from "@monkeytype/schemas/layouts";

import {
  getHandShapes,
  getHandsGeometry,
  getPose,
  HandsGeometry,
  PlacedKey,
  placeKeys,
  Point,
} from "../../../../src/ts/components/common/keymap/handsGeometry";
import { convertLayoutToKeymap } from "../../../../src/ts/components/common/keymap/keymapConverter";
import { KeyboardDefinition } from "../../../../src/ts/components/common/keymap/keymapLayouts";

import qwertyLayout from "../../../../static/layouts/qwerty.json";
import qwertzLayout from "../../../../static/layouts/qwertz.json";

const fingers = ["pinky", "ring", "middle", "index", "thumb"] as const;
const hands = ["left", "right"] as const;

function rowsOf(
  style: KeymapStyle,
  showAllKeys = false,
  layout = qwertyLayout as LayoutObject,
): KeyboardDefinition {
  return convertLayoutToKeymap(layout, { keymapStyle: style, showAllKeys });
}

function keysOf(
  style: KeymapStyle,
  showFirstRow = false,
  showAllKeys = false,
  layout = qwertyLayout as LayoutObject,
): PlacedKey[] {
  return placeKeys(rowsOf(style, showAllKeys, layout), showFirstRow);
}

function geometryOf(keys: PlacedKey[]): HandsGeometry {
  const geometry = getHandsGeometry(keys);
  if (geometry === undefined) throw new Error("no hands geometry");
  return geometry;
}

function keyByCode(keys: PlacedKey[], code: string): PlacedKey {
  const key = keys.find((it) => it.code === code);
  if (key === undefined) throw new Error(`no key ${code}`);
  return key;
}

function expectPoint(actual: Point, x: number, y: number, label: string): void {
  expect(actual.x, `${label} x`).toBeCloseTo(x);
  expect(actual.y, `${label} y`).toBeCloseTo(y);
}

function commandsOf(path: string): string {
  return (path.match(/[MLQZCAHVSTmlqzcahvst]/g) ?? []).join("");
}

function numbersOf(path: string): number[] {
  return (path.match(/-?(\d+\.?\d*|\.\d+)(e-?\d+)?/g) ?? []).map(Number);
}

function expectNumbers(path: string, expected: number[], label: string): void {
  const actual = numbersOf(path);
  expect(actual.length, `${label}: count of numbers in ${path}`).toBe(
    expected.length,
  );
  expected.forEach((value, i) => {
    expect(actual[i], `${label}: number ${i} in ${path}`).toBeCloseTo(value);
  });
}

describe("handsGeometry", () => {
  describe("placeKeys", () => {
    const rows: KeyboardDefinition = [
      [{ legends: ["1"], code: "Digit1" }],
      [
        { legends: ["a"], code: "KeyA", x: 0.5, width: 2 },
        { legends: ["b"], x: 0.25, y: 0.5, height: 2, rotation: 10 },
        { legends: ["c"], code: "KeyC" },
      ],
      [{ legends: ["d"], code: "KeyD" }],
    ];

    it("places key centres from x, y, width and height", () => {
      expect(placeKeys(rows, true)).toEqual([
        {
          legends: ["1"],
          code: "Digit1",
          x: 0.5,
          y: 0.5,
          width: 1,
          height: 1,
          rotation: 0,
          row: 0,
        },
        {
          legends: ["a"],
          code: "KeyA",
          x: 1.5,
          y: 1.5,
          width: 2,
          height: 1,
          rotation: 0,
          row: 1,
        },
        expect.objectContaining({
          legends: ["b"],
          x: 3.25,
          y: 2.5,
          width: 1,
          height: 2,
          rotation: 10,
          row: 1,
        }),
        expect.objectContaining({ code: "KeyC", x: 4.25, y: 1.5, row: 1 }),
        expect.objectContaining({ code: "KeyD", x: 0.5, y: 2.5, row: 2 }),
      ]);
    });

    it("leaves out a hidden first row and keeps the row indexes", () => {
      const keys = placeKeys(rows, false);
      expect(keys.map((key) => key.code)).not.toContain("Digit1");
      expect(keyByCode(keys, "KeyA")).toMatchObject({ y: 0.5, row: 1 });
      expect(keyByCode(keys, "KeyD")).toMatchObject({ y: 1.5, row: 2 });
    });

    it("returns no keys for an empty keyboard", () => {
      expect(placeKeys([], true)).toEqual([]);
    });

    it("places the qwerty staggered keys", () => {
      const keys = keysOf("staggered");
      const expected: [string, number, number][] = [
        ["KeyQ", 1, 0.5],
        ["KeyA", 1.5, 1.5],
        ["KeyF", 4.5, 1.5],
        ["KeyJ", 7.5, 1.5],
        ["Semicolon", 10.5, 1.5],
        ["KeyZ", 2, 2.5],
        ["Slash", 11, 2.5],
        ["Space", 6.5, 3.5],
      ];
      for (const [code, x, y] of expected) {
        expectPoint(keyByCode(keys, code), x, y, code);
      }
      expect(keyByCode(keys, "Space").width).toBe(6);
    });

    it("places all keys with the first row drawn", () => {
      const keys = keysOf("staggered", true, true);
      expectPoint(keyByCode(keys, "KeyA"), 2.25, 2.5, "KeyA");
      expectPoint(keyByCode(keys, "ShiftLeft"), 1.125, 3.5, "ShiftLeft");
      expectPoint(keyByCode(keys, "ShiftRight"), 13.625, 3.5, "ShiftRight");
      expectPoint(keyByCode(keys, "Space"), 6.875, 4.5, "Space");
    });
  });

  describe("getHandsGeometry", () => {
    it("returns nothing without keys", () => {
      expect(getHandsGeometry([])).toBeUndefined();
    });

    it.for([
      "KeyA",
      "KeyS",
      "KeyD",
      "KeyF",
      "KeyJ",
      "KeyK",
      "KeyL",
      "Semicolon",
      "Space",
    ])("returns nothing when %s is not drawn", (code) => {
      const keys = keysOf("staggered").filter((key) => key.code !== code);
      expect(getHandsGeometry(keys)).toBeUndefined();
    });

    it.for(["steno", "steno_matrix"] as const)(
      "returns nothing for %s",
      (style) => {
        expect(getHandsGeometry(keysOf(style))).toBeUndefined();
      },
    );

    it.for(
      (
        ["staggered", "alice", "matrix", "split", "split_matrix"] as const
      ).flatMap((style) => [
        { style, showFirstRow: false, showAllKeys: false },
        { style, showFirstRow: true, showAllKeys: false },
        { style, showFirstRow: true, showAllKeys: true },
      ]),
    )(
      "gives hands for $style firstRow=$showFirstRow allKeys=$showAllKeys (ansi and iso)",
      ({ style, showFirstRow, showAllKeys }) => {
        for (const layout of [qwertyLayout, qwertzLayout]) {
          const keys = keysOf(
            style,
            showFirstRow,
            showAllKeys,
            layout as LayoutObject,
          );
          expect(getHandsGeometry(keys)).toBeDefined();
        }
      },
    );

    it("takes the home keys of each finger", () => {
      const keys = keysOf("staggered");
      const { left, right } = geometryOf(keys).hands;
      const expected = [
        [left.home.pinky, "KeyA"],
        [left.home.ring, "KeyS"],
        [left.home.middle, "KeyD"],
        [left.home.index, "KeyF"],
        [right.home.index, "KeyJ"],
        [right.home.middle, "KeyK"],
        [right.home.ring, "KeyL"],
        [right.home.pinky, "Semicolon"],
      ] as const;
      for (const [home, code] of expected) {
        const key = keyByCode(keys, code);
        expectPoint(home, key.x, key.y, code);
      }
    });

    it("puts the hand origins beside the middle and ring home keys", () => {
      const geometry = geometryOf(keysOf("staggered"));
      expectPoint(geometry.hands.left.origin, 2.66, 1.5, "left origin");
      expectPoint(geometry.hands.right.origin, 9.34, 1.5, "right origin");
      expect(geometry.hands.left.angle).toBe(0);
      expect(geometry.hands.right.angle).toBe(0);
    });

    it("turns the hands with the alice keys", () => {
      const geometry = geometryOf(keysOf("alice"));
      expectPoint(geometry.hands.left.origin, 1.96, 1.7, "left origin");
      expect(geometry.hands.left.angle).toBe(10);
      expect(geometry.hands.right.angle).toBe(-10);
    });

    it("sets the resting tips relative to the home keys", () => {
      const { left, right } = geometryOf(keysOf("staggered")).hands;
      expectPoint(left.restTips.pinky, 1.48, 1.64, "left pinky");
      expectPoint(left.restTips.ring, 2.5, 1.48, "left ring");
      expectPoint(left.restTips.middle, 3.5, 1.42, "left middle");
      expectPoint(left.restTips.index, 4.5, 1.58, "left index");
      expectPoint(left.restTips.thumb, 5.18, 3.66, "left thumb");
      expectPoint(right.restTips.pinky, 10.52, 1.64, "right pinky");
      expectPoint(right.restTips.ring, 9.5, 1.48, "right ring");
      expectPoint(right.restTips.middle, 8.5, 1.42, "right middle");
      expectPoint(right.restTips.index, 7.5, 1.58, "right index");
      expectPoint(right.restTips.thumb, 6.82, 3.66, "right thumb");
    });

    it("keeps each thumb on its nearest space key on split keyboards", () => {
      const { left, right } = geometryOf(keysOf("split")).hands;
      expectPoint(left.restTips.thumb, 5.18, 3.66, "left thumb");
      // wanted 7.82, moved 0.6 inside the right space key
      expectPoint(right.restTips.thumb, 8.1, 3.66, "right thumb");
    });

    it.for(["split_matrix", "alice"] as const)(
      "keeps each thumb at least 0.6 inside its nearest space key on %s",
      (style) => {
        const keys = keysOf(style);
        const spaces = keys.filter((key) => key.code === "Space");
        expect(spaces.length).toBe(2);
        const geometry = geometryOf(keys);
        for (const hand of hands) {
          const d = hand === "left" ? 1 : -1;
          const index = keyByCode(keys, hand === "left" ? "KeyF" : "KeyJ");
          const wanted = index.x + d * 0.68;
          const [space] = [...spaces].sort(
            (a, b) => Math.abs(a.x - wanted) - Math.abs(b.x - wanted),
          ) as [PlacedKey];
          const x = Math.min(
            Math.max(wanted, space.x - space.width / 2 + 0.6),
            space.x + space.width / 2 - 0.6,
          );
          expectPoint(
            geometry.hands[hand].restTips.thumb,
            x,
            space.y + 0.16,
            `${hand} thumb`,
          );
        }
      },
    );

    it("fades the hands below the home row", () => {
      const { fade } = geometryOf(keysOf("staggered"));
      expect(fade.from).toBeCloseTo(4.2);
      expect(fade.to).toBeCloseTo(6.5);
    });

    it("moves the fade and the area down with the first row drawn", () => {
      const geometry = geometryOf(keysOf("staggered", true));
      expect(geometry.fade.from).toBeCloseTo(5.2);
      expect(geometry.fade.to).toBeCloseTo(7.5);
      expect(geometry.area.height).toBeCloseTo(8.5);
    });

    it("covers the keymap and the hands with its area", () => {
      const { area } = geometryOf(keysOf("staggered"));
      expect(area.x).toBeCloseTo(-2);
      expect(area.y).toBeCloseTo(-1);
      expect(area.width).toBeCloseTo(16.5);
      expect(area.height).toBeCloseTo(7.5);
    });

    it("is wide enough for the full alice keyboard", () => {
      const rows = rowsOf("alice", true);
      const rightEnd = Math.max(
        ...rows.map((row) =>
          row.reduce((sum, key) => sum + (key.x ?? 0) + (key.width ?? 1), 0),
        ),
      );
      const { area } = geometryOf(placeKeys(rows, true));
      expect(area.width).toBeCloseTo(rightEnd + 4);
    });
  });

  describe("getPose", () => {
    it("rests both hands: no shift, tips at rest", () => {
      const geometry = geometryOf(keysOf("staggered"));
      const pose = getPose(geometry);
      for (const hand of hands) {
        expect(pose[hand].shift).toEqual({ x: 0, y: 0 });
        expect(pose[hand].tips).toEqual(geometry.hands[hand].restTips);
      }
    });
  });

  describe("getHandShapes", () => {
    const geometry = (): HandsGeometry => geometryOf(keysOf("staggered"));
    const shapes = (): ReturnType<typeof getHandShapes> => {
      const it = geometry();
      return getHandShapes(it, getPose(it));
    };

    it("has the knuckles of both hands", () => {
      const { left, right } = shapes();
      const expected = {
        pinky: [1.46, 10.54, 4.22],
        ring: [2.22, 9.78, 3.8],
        middle: [2.98, 9.02, 3.7],
        index: [3.72, 8.28, 3.92],
        thumb: [3.52, 8.48, 6.25],
      } as const;
      for (const finger of fingers) {
        const [leftX, rightX, y] = expected[finger];
        expectPoint(left.fingers[finger].knuckle, leftX, y, `left ${finger}`);
        expectPoint(
          right.fingers[finger].knuckle,
          rightX,
          y,
          `right ${finger}`,
        );
      }
    });

    it("ends each finger at the tip of the pose", () => {
      const it = geometry();
      const rest = getPose(it);
      const { left } = getHandShapes(it, {
        left: {
          shift: rest.left.shift,
          tips: { ...rest.left.tips, index: { x: 6, y: 0.5 } },
        },
        right: rest.right,
      });
      expectPoint(left.fingers.index.tip, 6, 0.5, "left index tip");
      expect(numbersOf(left.fingers.index.path).slice(-2)).toEqual([6, 0.5]);
    });

    it("draws each finger as a stroked curve from knuckle to tip", () => {
      const { left } = shapes();
      const widths = {
        pinky: 0.74,
        ring: 0.8,
        middle: 0.82,
        index: 0.82,
        thumb: 0.88,
      };
      for (const finger of fingers) {
        const shape = left.fingers[finger];
        expect(commandsOf(shape.path), finger).toBe("MQ");
        expect(shape.width, finger).toBeCloseTo(widths[finger]);
        expect(shape.isFilled, finger).toBe(false);
      }
      // control: 28% of the way in x, 62% in y
      expectNumbers(
        left.fingers.pinky.path,
        [1.46, 4.22, 1.4656, 2.6204, 1.48, 1.64],
        "left pinky",
      );
      // the thumb has a fixed control point
      expectNumbers(
        left.fingers.thumb.path,
        [3.52, 6.25, 4.71, 5.6, 5.18, 3.66],
        "left thumb",
      );
    });

    it("draws the palm as a closed filled shape through the knuckles", () => {
      const { palm } = shapes().left;
      expect(commandsOf(palm.path)).toMatch(/^ML+Z$/);
      expect(palm.width).toBeCloseTo(0.74);
      expect(palm.isFilled).toBe(true);
      expectNumbers(
        palm.path,
        [
          1.46, 4.22, 2.22, 3.8, 2.98, 3.7, 3.76, 3.92, 3.68, 5.4, 3.28, 7.9,
          1.74, 7.9, 1.46, 5.4,
        ],
        "left palm",
      );
    });

    it("turns the knuckles with the hand on alice", () => {
      const it = geometryOf(keysOf("alice"));
      const { left, right } = getHandShapes(it, getPose(it));
      expect(left.fingers.middle.knuckle.x).toBeCloseTo(1.8931, 4);
      expect(left.fingers.middle.knuckle.y).toBeCloseTo(3.9222, 4);
      // right hand: mirrored (d = -1) and turned by -10 degrees
      const a = (-10 * Math.PI) / 180;
      const { origin } = it.hands.right;
      expectPoint(
        right.fingers.middle.knuckle,
        origin.x - 0.32 * Math.cos(a) - 2.2 * Math.sin(a),
        origin.y - 0.32 * Math.sin(a) + 2.2 * Math.cos(a),
        "right middle",
      );
    });

    it("moves knuckles and palm, but not the tips, with the hand's shift", () => {
      const it = geometry();
      const rest = getPose(it);
      const before = getHandShapes(it, rest);
      const after = getHandShapes(it, {
        left: { shift: { x: 1, y: 0.5 }, tips: rest.left.tips },
        right: rest.right,
      });

      for (const finger of fingers) {
        const from = before.left.fingers[finger];
        const to = after.left.fingers[finger];
        expectPoint(
          to.knuckle,
          from.knuckle.x + 1,
          from.knuckle.y + 0.5,
          `${finger} knuckle`,
        );
        expectPoint(to.tip, from.tip.x, from.tip.y, `${finger} tip`);
      }
      expectNumbers(
        after.left.palm.path,
        numbersOf(before.left.palm.path).map((n, i) =>
          i % 2 === 0 ? n + 1 : n + 0.5,
        ),
        "shifted palm",
      );
      expectNumbers(
        after.left.fingers.thumb.path,
        [4.52, 6.75, 5.71, 6.1, 5.18, 3.66],
        "shifted thumb",
      );
      expect(after.right).toEqual(before.right);
    });
  });
});
