import {
  LayoutNameSchema,
  LayoutObjectSchema,
} from "@monkeytype/schemas/layouts";
import { describe, expect, it } from "vitest";

import {
  getHandsGeometry,
  getPresses,
  placeKeys,
} from "../../../../src/ts/components/common/keymap/handsGeometry";
import { convertLayoutToKeymap } from "../../../../src/ts/components/common/keymap/keymapConverter";
import ansiFile from "../../../../static/layouts/turkish_q.json";
import isoFile from "../../../../static/layouts/turkish_q_iso.json";

const layout = LayoutObjectSchema.parse(isoFile);
const keys = placeKeys(
  convertLayoutToKeymap(layout, {
    keymapStyle: "staggered",
    showAllKeys: false,
  }),
  true,
);

/** the fingers and the keys they press, e.g. "right pinky Backslash" */
function pressed(character: string): string[] {
  const geometry = getHandsGeometry(keys);
  if (geometry === undefined) throw new Error("no hands geometry");
  return getPresses(keys, geometry, character).map(
    ({ hand, finger, key }) => `${hand} ${finger} ${key?.code ?? "shift"}`,
  );
}

describe("turkish_q_iso layout", () => {
  it("can be chosen as a layout", () => {
    expect(LayoutNameSchema.safeParse("turkish_q_iso").success).toBe(true);
    expect(layout.type).toBe("iso");
  });

  it("has every character of turkish_q", () => {
    const characters = (file: { keys: Record<string, string[][]> }): string[] =>
      Object.values(file.keys).flat(2);

    expect(characters(isoFile)).toEqual(
      expect.arrayContaining(characters(ansiFile)),
    );
  });

  it.for([
    [",", ["right pinky Backslash"]],
    [";", ["right pinky Backslash", "left pinky shift"]],
    ["<", ["left pinky IntlBackslash"]],
    [">", ["left pinky IntlBackslash", "right pinky shift"]],
    ["i", ["right pinky Quote"]],
    ["İ", ["right pinky Quote", "left pinky shift"]],
    ["ı", ["right middle KeyI"]],
    ["ğ", ["right pinky BracketLeft"]],
    ["ö", ["right middle Comma"]],
    ["ç", ["right ring Period"]],
    [".", ["right pinky Slash"]],
  ] as const)("presses %s with the right fingers", ([character, expected]) => {
    expect(pressed(character)).toEqual(expected);
  });

  it.for([
    ["@", "left pinky KeyQ"],
    ["€", "left middle KeyE"],
    ["₺", "left index KeyT"],
    ["#", "left middle Digit3"],
  ] as const)("knows the AltGr character %s", ([character, expected]) => {
    expect(pressed(character)).toEqual([expected]);
  });
});
