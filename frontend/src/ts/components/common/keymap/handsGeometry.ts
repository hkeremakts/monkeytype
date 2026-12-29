// Where the hands of the keymap rest and reach, and which fingers press. All
// numbers are in key units, from the top left corner of the drawn rows. Nothing
// is measured in the page.

import { KeyboardDefinition } from "./keymapLayouts";

export type Point = { x: number; y: number };
type Hand = "left" | "right";
type Finger = "pinky" | "ring" | "middle" | "index" | "thumb";
type HomeFinger = Exclude<Finger, "thumb">;

/** a drawn key; x and y are its centre, in key units */
export type PlacedKey = {
  code?: string;
  legends: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  /** index of its row in the KeyboardDefinition (0 = number row) */
  row: number;
};

type HandFrame = {
  /** (mx, my) */
  origin: Point;
  /** a, in degrees */
  angle: number;
  /** centres of the home keys */
  home: Record<HomeFinger, Point>;
  restTips: Record<Finger, Point>;
};

export type HandsGeometry = {
  hands: Record<Hand, HandFrame>;
  /** what the svg covers */
  area: { x: number; y: number; width: number; height: number };
  /** y where the hands start to fade, and where they are gone */
  fade: { from: number; to: number };
};

type Pose = Record<Hand, { shift: Point; tips: Record<Finger, Point> }>;
export type Shape = { path: string; width: number; isFilled: boolean };
export type FingerShape = Shape & { knuckle: Point; tip: Point };
type HandShapes = { palm: Shape; fingers: Record<Finger, FingerShape> };
/** a finger on its way to a key */
export type Press = {
  hand: Hand;
  finger: Finger;
  /** centre of the key, or of the spot where an undrawn shift key would be */
  target: Point;
  /** missing when the shift key is not drawn */
  key?: PlacedKey;
};

const homeCodes: Record<Hand, Record<HomeFinger, string>> = {
  left: { pinky: "KeyA", ring: "KeyS", middle: "KeyD", index: "KeyF" },
  right: { pinky: "Semicolon", ring: "KeyL", middle: "KeyK", index: "KeyJ" },
};

/** 1 for the left hand, -1 for the mirrored right hand */
const directions: Record<Hand, 1 | -1> = { left: 1, right: -1 };

/** the codes each finger presses, whatever the layout puts on them */
const fingerCodes: [Hand, Finger, string][] = [
  ["left", "pinky", "Backquote Digit1 KeyQ KeyA KeyZ IntlBackslash"],
  ["left", "ring", "Digit2 KeyW KeyS KeyX"],
  ["left", "middle", "Digit3 KeyE KeyD KeyC"],
  ["left", "index", "Digit4 Digit5 KeyR KeyT KeyF KeyG KeyV KeyB"],
  ["right", "index", "Digit6 Digit7 KeyY KeyU KeyH KeyJ KeyN KeyM"],
  ["right", "middle", "Digit8 KeyI KeyK Comma"],
  ["right", "ring", "Digit9 KeyO KeyL Period"],
  ["right", "pinky", "Digit0 Minus Equal KeyP BracketLeft BracketRight"],
  ["right", "pinky", "Backslash Semicolon Quote Slash"],
  ["right", "thumb", "Space"],
];

const fingersByCode = new Map(
  fingerCodes.flatMap(([hand, finger, codes]) =>
    codes.split(" ").map((code) => [code, { hand, finger }] as const),
  ),
);

const shiftCodes: Record<Hand, string> = {
  left: "ShiftLeft",
  right: "ShiftRight",
};

/** how far beside the letter keys an undrawn shift key would be */
const SHIFT_SPOT = 1.25;

/** how far a hand follows its reaching finger */
const HAND_FOLLOW = 0.22;

const fingerWidths: Record<Finger, number> = {
  pinky: 0.74,
  ring: 0.8,
  middle: 0.82,
  index: 0.82,
  thumb: 0.88,
};

// offsets in the frame of a hand
const knuckles: Record<Finger, [number, number]> = {
  pinky: [-1.2, 2.72],
  ring: [-0.44, 2.3],
  middle: [0.32, 2.2],
  index: [1.06, 2.42],
  thumb: [0.86, 4.75],
};
const thumbControl: [number, number] = [2.05, 4.1];
const palmBase: [number, number][] = [
  [1.1, 2.42],
  [1.02, 3.9],
  [0.62, 6.4],
  [-0.92, 6.4],
  [-1.2, 3.9],
];
const palmWidth = 0.74;

export function placeKeys(
  rows: KeyboardDefinition,
  showFirstRow: boolean,
): PlacedKey[] {
  const keys: PlacedKey[] = [];
  let drawnRows = 0;

  rows.forEach((row, rowIndex) => {
    if (rowIndex === 0 && !showFirstRow) return;

    let rowEnd = 0;
    for (const key of row) {
      const { code, legends, x = 0, y = 0 } = key;
      const { width = 1, height = 1, rotation = 0 } = key;
      const left = rowEnd + x;
      keys.push({
        code,
        legends,
        x: left + width / 2,
        y: drawnRows + y + height / 2,
        width,
        height,
        rotation,
        row: rowIndex,
      });
      rowEnd = left + width;
    }
    drawnRows++;
  });

  return keys;
}

/** a point given in the frame of a hand, mirrored and turned with it */
function at(
  hand: Hand,
  frame: Pick<HandFrame, "origin" | "angle">,
  [x, y]: [number, number],
  shift: Point = { x: 0, y: 0 },
): Point {
  const d = directions[hand];
  const a = (frame.angle * Math.PI) / 180;
  return {
    x: frame.origin.x + shift.x + d * x * Math.cos(a) - y * Math.sin(a),
    y: frame.origin.y + shift.y + d * x * Math.sin(a) + y * Math.cos(a),
  };
}

function getHandFrame(
  hand: Hand,
  keys: PlacedKey[],
  spaces: PlacedKey[],
): HandFrame | undefined {
  const find = (finger: HomeFinger): PlacedKey | undefined =>
    keys.find((key) => key.code === homeCodes[hand][finger]);
  const pinky = find("pinky");
  const ring = find("ring");
  const middle = find("middle");
  const index = find("index");
  const [firstSpace] = spaces;
  if (
    pinky === undefined ||
    ring === undefined ||
    middle === undefined ||
    index === undefined ||
    firstSpace === undefined
  ) {
    return undefined;
  }

  const d = directions[hand];
  const wantedThumbX = index.x + d * 0.68;
  const space = spaces.reduce(
    (nearest, key) =>
      Math.abs(key.x - wantedThumbX) < Math.abs(nearest.x - wantedThumbX)
        ? key
        : nearest,
    firstSpace,
  );
  const thumbX = Math.min(
    Math.max(wantedThumbX, space.x - space.width / 2 + 0.6),
    space.x + space.width / 2 - 0.6,
  );

  return {
    origin: {
      x: (middle.x + ring.x) / 2 - d * 0.34,
      y: (middle.y + ring.y) / 2,
    },
    angle: middle.rotation,
    home: {
      pinky: { x: pinky.x, y: pinky.y },
      ring: { x: ring.x, y: ring.y },
      middle: { x: middle.x, y: middle.y },
      index: { x: index.x, y: index.y },
    },
    restTips: {
      pinky: { x: pinky.x + d * -0.02, y: pinky.y + 0.14 },
      ring: { x: ring.x, y: ring.y - 0.02 },
      middle: { x: middle.x, y: middle.y - 0.08 },
      index: { x: index.x, y: index.y + 0.08 },
      thumb: { x: thumbX, y: space.y + 0.16 },
    },
  };
}

/** undefined when a home key or the space key is not drawn (steno) */
export function getHandsGeometry(keys: PlacedKey[]): HandsGeometry | undefined {
  const spaces = keys.filter((key) => key.code === "Space");
  const left = getHandFrame("left", keys, spaces);
  const right = getHandFrame("right", keys, spaces);
  if (left === undefined || right === undefined) return undefined;

  const homeRowY = left.home.index.y;
  const rightEnd = Math.max(...keys.map((key) => key.x + key.width / 2));

  return {
    hands: { left, right },
    // ends where the fade ends
    area: { x: -2, y: -1, width: rightEnd + 4, height: homeRowY + 6 },
    fade: { from: homeRowY + 2.7, to: homeRowY + 5 },
  };
}

function hasFinger({ code }: PlacedKey): boolean {
  return code !== undefined && fingersByCode.has(code);
}

/**
 * The code that types a character, and its legend index: the lowest index over
 * all keys, then the first key in drawing order.
 */
function findCharacter(
  keys: PlacedKey[],
  character: string,
): { code: string; index: number } | undefined {
  // some layouts also have a space on unused letter keys
  if (character === " ") return { code: "Space", index: 0 };

  let found: { code: string; index: number } | undefined;
  for (const key of keys) {
    const index = key.legends.indexOf(character);
    if (key.code === undefined || index === -1 || !hasFinger(key)) continue;
    if (found === undefined || index < found.index) {
      found = { code: key.code, index };
    }
  }
  return found;
}

/** the press of the pinky that holds shift */
function getShiftPress(hand: Hand, keys: PlacedKey[]): Press | undefined {
  const finger = "pinky";
  const key = keys.find((it) => it.code === shiftCodes[hand]);
  if (key !== undefined) {
    return { hand, finger, target: { x: key.x, y: key.y }, key };
  }

  const shiftRow = keys.find((it) => it.code === "KeyZ")?.row;
  const letters = keys.filter((it) => it.row === shiftRow && hasFinger(it));
  const end = hand === "left" ? letters[0] : letters[letters.length - 1];
  if (end === undefined) return undefined;
  const x = end.x - directions[hand] * SHIFT_SPOT;
  return { hand, finger, target: { x, y: end.y } };
}

/** the character's finger first, then shift's. Empty: both hands rest */
export function getPresses(
  keys: PlacedKey[],
  geometry: HandsGeometry,
  character: string | undefined,
): Press[] {
  if (character === undefined || character === "") return [];
  const found = findCharacter(keys, character);
  if (found === undefined) return [];
  const assigned = fingersByCode.get(found.code);
  if (assigned === undefined) return [];

  // a code can be drawn twice: take the key nearest to the resting finger
  const { hand, finger } = assigned;
  const rest = geometry.hands[hand].restTips[finger];
  const distance = (key: PlacedKey): number =>
    Math.hypot(key.x - rest.x, key.y - rest.y);
  const [key] = keys
    .filter((it) => it.code === found.code)
    .sort((a, b) => distance(a) - distance(b));
  if (key === undefined) return [];

  const presses: Press[] = [
    { hand, finger, target: { x: key.x, y: key.y }, key },
  ];
  // legends: base, shift, AltGr, shift + AltGr
  if (found.index === 1 || found.index === 3) {
    const shift = getShiftPress(hand === "left" ? "right" : "left", keys);
    if (shift !== undefined) presses.push(shift);
  }
  return presses;
}

/** pressing fingers reach for their targets, all others rest */
export function getPose(
  geometry: HandsGeometry,
  presses: readonly Press[] = [],
): Pose {
  const { left, right } = geometry.hands;
  const pose: Pose = {
    left: { shift: { x: 0, y: 0 }, tips: { ...left.restTips } },
    right: { shift: { x: 0, y: 0 }, tips: { ...right.restTips } },
  };

  for (const { hand, finger, target } of presses) {
    const { shift, tips } = pose[hand];
    // the thumb only goes down, and takes no hand with it
    if (finger === "thumb") {
      tips.thumb = { x: tips.thumb.x, y: target.y + 0.06 };
      continue;
    }
    tips[finger] = { x: target.x, y: target.y + 0.1 };
    const home = geometry.hands[hand].home[finger];
    shift.x += HAND_FOLLOW * (target.x - home.x);
    shift.y += HAND_FOLLOW * (target.y - home.y);
  }

  return pose;
}

/** the pose part of the way between two: 0 = from, 1 = to */
export function blendPoses(from: Pose, to: Pose, progress: number): Pose {
  const blend = (a: Point, b: Point): Point => ({
    x: a.x + progress * (b.x - a.x),
    y: a.y + progress * (b.y - a.y),
  });
  const blendHand = (hand: Hand): Pose[Hand] => {
    const a = from[hand];
    const b = to[hand];
    return {
      shift: blend(a.shift, b.shift),
      tips: {
        pinky: blend(a.tips.pinky, b.tips.pinky),
        ring: blend(a.tips.ring, b.tips.ring),
        middle: blend(a.tips.middle, b.tips.middle),
        index: blend(a.tips.index, b.tips.index),
        thumb: blend(a.tips.thumb, b.tips.thumb),
      },
    };
  };
  return { left: blendHand("left"), right: blendHand("right") };
}

function point({ x, y }: Point): string {
  return `${x} ${y}`;
}

function getShapesOfHand(
  hand: Hand,
  frame: HandFrame,
  { shift, tips }: Pose[Hand],
): HandShapes {
  const finger = (name: Finger): FingerShape => {
    const knuckle = at(hand, frame, knuckles[name], shift);
    const tip = tips[name];
    const control =
      name === "thumb"
        ? at(hand, frame, thumbControl, shift)
        : {
            x: knuckle.x + 0.28 * (tip.x - knuckle.x),
            y: knuckle.y + 0.62 * (tip.y - knuckle.y),
          };
    return {
      path: `M${point(knuckle)}Q${point(control)} ${point(tip)}`,
      width: fingerWidths[name],
      isFilled: false,
      knuckle,
      tip,
    };
  };

  const fingers = {
    pinky: finger("pinky"),
    ring: finger("ring"),
    middle: finger("middle"),
    index: finger("index"),
    thumb: finger("thumb"),
  };
  const outline = [
    fingers.pinky.knuckle,
    fingers.ring.knuckle,
    fingers.middle.knuckle,
    ...palmBase.map((offset) => at(hand, frame, offset, shift)),
  ];

  return {
    palm: {
      path: `M${outline.map(point).join("L")}Z`,
      width: palmWidth,
      isFilled: true,
    },
    fingers,
  };
}

export function getHandShapes(
  geometry: HandsGeometry,
  pose: Pose,
): Record<Hand, HandShapes> {
  return {
    left: getShapesOfHand("left", geometry.hands.left, pose.left),
    right: getShapesOfHand("right", geometry.hands.right, pose.right),
  };
}
