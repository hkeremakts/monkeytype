import { describe, expect, it } from "vitest";

import { KeymapStyle } from "@monkeytype/schemas/configs";
import { LayoutObject } from "@monkeytype/schemas/layouts";

import {
  blendPoses,
  getHandShapes,
  getHandsGeometry,
  getPose,
  getPresses,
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
      expect(left.fingers.middle.knuckle.y).toBeCloseTo(3.9221, 4);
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

/** qwerty with other characters on some keys of the q row */
function qwertyWith(changes: Record<number, string[]>): LayoutObject {
  const layout = structuredClone(qwertyLayout as LayoutObject);
  for (const [column, legends] of Object.entries(changes)) {
    layout.keys.row2[Number(column)] = legends;
  }
  return layout;
}

function pressesOf(
  keys: PlacedKey[],
  character: string | undefined,
): ReturnType<typeof getPresses> {
  return getPresses(keys, geometryOf(keys), character);
}

/** fails every comparison when there is no press */
const nowhere: Point = { x: NaN, y: NaN };

function fingersOf(keys: PlacedKey[], character: string | undefined): string[] {
  return pressesOf(keys, character).map(
    (press) => `${press.hand} ${press.finger}`,
  );
}

const fingerCodes = {
  "left pinky": "Backquote Digit1 KeyQ KeyA KeyZ IntlBackslash",
  "left ring": "Digit2 KeyW KeyS KeyX",
  "left middle": "Digit3 KeyE KeyD KeyC",
  "left index": "Digit4 Digit5 KeyR KeyT KeyF KeyG KeyV KeyB",
  "right index": "Digit6 Digit7 KeyY KeyU KeyH KeyJ KeyN KeyM",
  "right middle": "Digit8 KeyI KeyK Comma",
  "right ring": "Digit9 KeyO KeyL Period",
  "right pinky":
    "Digit0 Minus Equal KeyP BracketLeft BracketRight Backslash Semicolon Quote Slash",
  "right thumb": "Space",
};

/** the full keyboard, with "§" only on the key(s) of this code */
function keysWithCharacterOn(code: string | undefined): PlacedKey[] {
  const keys = keysOf("staggered", true, true).map((key) => ({
    ...key,
    legends: key.code === code ? ["§", "§", "", ""] : ["", "", "", ""],
  }));
  if (code !== undefined && keys.some((key) => key.code === code)) return keys;
  const added: PlacedKey = {
    code,
    legends: ["§", "§", "", ""],
    x: 3,
    y: 1.5,
    width: 1,
    height: 1,
    rotation: 0,
    row: 1,
  };
  return [...keys, added];
}

describe("handsGeometry presses", () => {
  describe("getPresses: which finger", () => {
    it.for(
      Object.entries(fingerCodes).flatMap(([finger, codes]) =>
        codes.split(" ").map((code) => ({ code, finger })),
      ),
    )("presses $code with the $finger", ({ code, finger }) => {
      expect(fingersOf(keysWithCharacterOn(code), "§")).toEqual([finger]);
    });

    it.for([
      "Tab",
      "Enter",
      "ControlLeft",
      "ShiftLeft",
      "Backspace",
      undefined,
    ])("ignores a character on a key without a finger: %s", (code) => {
      expect(pressesOf(keysWithCharacterOn(code), "§")).toEqual([]);
    });

    it("returns the hand, finger, centre of the key and the key", () => {
      const keys = keysOf("staggered");

      expect(pressesOf(keys, "e")).toEqual([
        {
          hand: "left",
          finger: "middle",
          target: { x: 3, y: 0.5 },
          key: keyByCode(keys, "KeyE"),
        },
      ]);
    });

    it("goes by the physical key, not by the letter on it (qwertz z)", () => {
      const keys = keysOf(
        "staggered",
        false,
        false,
        qwertzLayout as LayoutObject,
      );

      expect(fingersOf(keys, "z")).toEqual(["right index"]);
      expect(pressesOf(keys, "z")[0]?.key?.code).toBe("KeyY");
    });

    it("types a space with Space, not with a letter key that has one", () => {
      const keys = keysOf(
        "staggered",
        false,
        false,
        qwertyWith({ 0: [" ", " "] }),
      );

      expect(pressesOf(keys, " ")).toEqual([
        {
          hand: "right",
          finger: "thumb",
          target: { x: 6.5, y: 3.5 },
          key: keyByCode(keys, "Space"),
        },
      ]);
    });

    it("takes the lowest legend index over all keys", () => {
      const layout = qwertyWith({ 0: ["q", "u"] });

      expect(fingersOf(keysOf("staggered", false, false, layout), "u")).toEqual(
        ["right index"],
      );
    });

    it("takes the first key in drawing order at a tie", () => {
      const layout = qwertyWith({ 2: ["§", "§"], 6: ["§", "§"] });

      expect(fingersOf(keysOf("staggered", false, false, layout), "§")).toEqual(
        ["left middle"],
      );
    });

    it("takes the space key nearest to the thumb on split", () => {
      const [press] = pressesOf(keysOf("split"), " ");

      expect(press?.finger).toBe("thumb");
      expect(press?.key?.x).toBeCloseTo(9);
      expect(press?.target.x).toBeCloseTo(9);
    });

    it("takes the B key nearest to the left index on alice", () => {
      const [press] = pressesOf(keysOf("alice"), "b");

      expect(press).toMatchObject({ hand: "left", finger: "index" });
      expectPoint(press?.target ?? nowhere, 4.95, 3.35, "KeyB");
    });
  });

  describe("getPresses: shift", () => {
    it.for([
      { character: "T", finger: "left index", shift: "right pinky" },
      { character: "P", finger: "right pinky", shift: "left pinky" },
    ])(
      "adds the other hand's pinky after the finger for $character",
      ({ character, finger, shift }) => {
        expect(fingersOf(keysOf("staggered"), character)).toEqual([
          finger,
          shift,
        ]);
      },
    );

    it("targets 1.25 right of the last key of the shift row without a shift key", () => {
      const press = pressesOf(keysOf("staggered"), "T")[1];

      expect(press?.key).toBeUndefined();
      expectPoint(press?.target ?? nowhere, 12.25, 2.5, "right shift spot");
    });

    it("targets 1.25 left of the first key of the shift row without a shift key", () => {
      const press = pressesOf(keysOf("staggered"), "P")[1];

      expect(press?.key).toBeUndefined();
      expectPoint(press?.target ?? nowhere, 0.75, 2.5, "left shift spot");
    });

    it("starts the ISO shift row at IntlBackslash", () => {
      const keys = keysOf(
        "staggered",
        false,
        false,
        qwertzLayout as LayoutObject,
      );
      const press = pressesOf(keys, "P")[1];

      expectPoint(keyByCode(keys, "IntlBackslash"), 0.75, 2.5, "IntlBackslash");
      expect(press?.key).toBeUndefined();
      expectPoint(press?.target ?? nowhere, -0.5, 2.5, "left shift spot");
    });

    it.for([
      { character: "T", code: "ShiftRight", x: 13.625 },
      { character: "P", code: "ShiftLeft", x: 1.125 },
    ])("targets the drawn $code for $character", ({ character, code, x }) => {
      const keys = keysOf("staggered", true, true);
      const press = pressesOf(keys, character)[1];

      expect(press?.key).toEqual(keyByCode(keys, code));
      expectPoint(press?.target ?? nowhere, x, 3.5, code);
    });

    it("has a left shift key but no right one on the full matrix", () => {
      const keys = keysOf("matrix", true, true);

      expect(pressesOf(keys, "P")[1]?.key?.code).toBe("ShiftLeft");
      expect(pressesOf(keys, "T")[1]?.finger).toBe("pinky");
      expect(pressesOf(keys, "T")[1]?.key).toBeUndefined();
    });

    it("needs shift for legend index 3, not for index 2 (AltGr)", () => {
      const layout = qwertyWith({ 2: ["e", "E", "€", "¢"] });
      const keys = keysOf("staggered", false, false, layout);

      expect(fingersOf(keys, "€")).toEqual(["left middle"]);
      expect(fingersOf(keys, "¢")).toEqual(["left middle", "right pinky"]);
    });

    it("needs no shift on a layout with one legend per key", () => {
      const layout = qwertyWith({ 2: ["ä", "ä", "", ""] });
      const keys = keysOf("staggered", false, false, layout);

      expect(fingersOf(keys, "ä")).toEqual(["left middle"]);
      expect(fingersOf(keys, "Ä")).toEqual([]);
    });
  });

  describe("getPresses: nothing to press", () => {
    it.for([undefined, "", "é", "\uD83D", "\n", "Tab"])(
      "returns no press for %j",
      (character) => {
        expect(pressesOf(keysOf("staggered"), character)).toEqual([]);
        expect(pressesOf(keysOf("staggered", true, true), character)).toEqual(
          [],
        );
      },
    );

    it.for(["7", "!"])(
      "returns no press for %s with the number row hidden",
      (character) => {
        expect(pressesOf(keysOf("staggered"), character)).toEqual([]);
      },
    );
  });

  describe("getPose with presses", () => {
    const poseFor = (
      character: string,
    ): { geometry: HandsGeometry; pose: ReturnType<typeof getPose> } => {
      const keys = keysOf("staggered");
      const geometry = geometryOf(keys);
      return {
        geometry,
        pose: getPose(geometry, getPresses(keys, geometry, character)),
      };
    };

    it("puts the pressing tip 0.1 below the key and moves the hand towards it", () => {
      const { geometry, pose } = poseFor("e");

      expectPoint(pose.left.tips.middle, 3, 0.6, "left middle tip");
      expectPoint(pose.left.shift, -0.11, -0.22, "left shift");
      for (const finger of ["pinky", "ring", "index", "thumb"] as const) {
        expect(pose.left.tips[finger], finger).toEqual(
          geometry.hands.left.restTips[finger],
        );
      }
      expect(pose.right.shift).toEqual({ x: 0, y: 0 });
      expect(pose.right.tips).toEqual(geometry.hands.right.restTips);
    });

    it("reaches for the shift spot without a key, too", () => {
      const { pose } = poseFor("T");

      expectPoint(pose.left.tips.index, 5, 0.6, "left index tip");
      expectPoint(pose.left.shift, 0.11, -0.22, "left shift");
      expectPoint(pose.right.tips.pinky, 12.25, 2.6, "right pinky tip");
      expectPoint(pose.right.shift, 0.385, 0.22, "right shift");
    });

    it("reaches with the left pinky for the left shift spot", () => {
      const { pose } = poseFor("P");

      expectPoint(pose.right.tips.pinky, 10, 0.6, "right pinky tip");
      expectPoint(pose.left.tips.pinky, 0.75, 2.6, "left pinky tip");
      expectPoint(pose.left.shift, -0.165, 0.22, "left shift");
    });

    it("moves the pressing thumb down only, and no hand with it", () => {
      const { geometry, pose } = poseFor(" ");

      expectPoint(pose.right.tips.thumb, 6.82, 3.56, "right thumb tip");
      expect(pose.right.shift).toEqual({ x: 0, y: 0 });
      expect(pose.left.shift).toEqual({ x: 0, y: 0 });
      expect(pose.left.tips).toEqual(geometry.hands.left.restTips);
    });

    it("leaves the resting tips of the geometry as they were", () => {
      const { geometry } = poseFor("T");

      expectPoint(geometry.hands.left.restTips.index, 4.5, 1.58, "left index");
      expectPoint(geometry.hands.right.restTips.pinky, 10.52, 1.64, "pinky");
    });
  });
});

describe("handsGeometry blendPoses", () => {
  type Pose = ReturnType<typeof getPose>;

  const posesOf = (): { rest: Pose; reach: Pose } => {
    const keys = keysOf("staggered");
    const geometry = geometryOf(keys);
    return {
      rest: getPose(geometry),
      // both hands move: left index to t, right pinky to shift
      reach: getPose(geometry, getPresses(keys, geometry, "T")),
    };
  };

  function expectPose(actual: Pose, expected: Pose): void {
    for (const hand of hands) {
      const { shift, tips } = expected[hand];
      expectPoint(actual[hand].shift, shift.x, shift.y, `${hand} shift`);
      for (const finger of fingers) {
        const { x, y } = tips[finger];
        expectPoint(actual[hand].tips[finger], x, y, `${hand} ${finger}`);
      }
    }
  }

  it("is linear for the shift and all five tips of both hands", () => {
    const { rest, reach } = posesOf();
    const mix = (a: Point, b: Point): Point => ({
      x: a.x + 0.25 * (b.x - a.x),
      y: a.y + 0.25 * (b.y - a.y),
    });
    const expected = structuredClone(rest);
    for (const hand of hands) {
      expected[hand].shift = mix(rest[hand].shift, reach[hand].shift);
      for (const finger of fingers) {
        expected[hand].tips[finger] = mix(
          rest[hand].tips[finger],
          reach[hand].tips[finger],
        );
      }
    }

    expectPose(blendPoses(rest, reach, 0.25), expected);
  });

  it("is half way from rest to e at progress 0.5", () => {
    const keys = keysOf("staggered");
    const geometry = geometryOf(keys);
    const reach = getPose(geometry, getPresses(keys, geometry, "e"));

    const { left } = blendPoses(getPose(geometry), reach, 0.5);

    expectPoint(left.tips.middle, 3.25, 1.01, "left middle tip");
    expectPoint(left.shift, -0.055, -0.11, "left shift");
    expectPoint(left.tips.index, 4.5, 1.58, "left index tip");
  });

  it("gives from at progress 0 and to at progress 1", () => {
    const { rest, reach } = posesOf();

    expectPose(blendPoses(rest, reach, 0), rest);
    expectPose(blendPoses(rest, reach, 1), reach);
  });

  it("changes neither input", () => {
    const { rest, reach } = posesOf();
    const before = structuredClone({ rest, reach });

    blendPoses(rest, reach, 0.5);

    expect({ rest, reach }).toEqual(before);
  });
});
