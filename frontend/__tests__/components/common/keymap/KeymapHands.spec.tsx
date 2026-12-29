import type * as AnimeModule from "animejs";

import { KeymapStyle } from "@monkeytype/schemas/configs";
import { LayoutObject } from "@monkeytype/schemas/layouts";
import { cleanup, render } from "@solidjs/testing-library";
import { batch, createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getHandShapes,
  getHandsGeometry,
  getPose,
  getPresses,
  HandsGeometry,
  PlacedKey,
  placeKeys,
  Point,
  Press,
} from "../../../../src/ts/components/common/keymap/handsGeometry";
import { Keymap } from "../../../../src/ts/components/common/keymap/Keymap";
import { convertLayoutToKeymap } from "../../../../src/ts/components/common/keymap/keymapConverter";
import { KeymapHands } from "../../../../src/ts/components/common/keymap/KeymapHands";
import qwertyLayout from "../../../../static/layouts/qwerty.json";

type GlideParams = {
  progress: number;
  duration: number;
  ease: string;
  onUpdate: () => void;
  onComplete: () => void;
};
type Glide = {
  state: { progress: number };
  params: GlideParams;
  pause: ReturnType<typeof vi.fn>;
};

const { glides } = vi.hoisted(() => ({ glides: [] as Glide[] }));

// only the hands' glide is recorded: the keys animate as usual
vi.mock("animejs", async (importOriginal) => {
  const original = await importOriginal<typeof AnimeModule>();
  return {
    ...original,
    animate: (target: unknown, params: unknown) => {
      if (
        typeof target !== "object" ||
        target === null ||
        !("progress" in target)
      ) {
        return original.animate(target as never, params as never);
      }
      const pause = vi.fn();
      glides.push({
        state: target as Glide["state"],
        params: params as GlideParams,
        pause,
      });
      return { pause };
    },
  };
});

type Pose = ReturnType<typeof getPose>;
type Board = { keys: PlacedKey[]; geometry: HandsGeometry };

const hands = ["left", "right"] as const;
const fingers = ["pinky", "ring", "middle", "index", "thumb"] as const;

let isMotionReduced = false;

function boardOf(style: KeymapStyle = "staggered"): Board {
  const rows = convertLayoutToKeymap(qwertyLayout as LayoutObject, {
    keymapStyle: style,
    showAllKeys: false,
  });
  const keys = placeKeys(rows, false);
  const geometry = getHandsGeometry(keys);
  if (geometry === undefined) throw new Error("no hands geometry");
  return { keys, geometry };
}

function pressesOf({ keys, geometry }: Board, character?: string): Press[] {
  return getPresses(keys, geometry, character);
}

function poseOf(board: Board, character?: string): Pose {
  return getPose(board.geometry, pressesOf(board, character));
}

/** the pose the hands must have drawn part of the way, worked out here */
function between(from: Pose, to: Pose, progress: number): Pose {
  const mix = (a: Point, b: Point): Point => ({
    x: a.x + progress * (b.x - a.x),
    y: a.y + progress * (b.y - a.y),
  });
  const pose = structuredClone(from);
  for (const hand of hands) {
    pose[hand].shift = mix(from[hand].shift, to[hand].shift);
    for (const finger of fingers) {
      pose[hand].tips[finger] = mix(
        from[hand].tips[finger],
        to[hand].tips[finger],
      );
    }
  }
  return pose;
}

function numbers(value: string | null | undefined): number[] {
  return (value?.match(/-?(\d+\.?\d*|\.\d+)(e-?\d+)?/g) ?? []).map(Number);
}

function isSame(a: number[], b: number[]): boolean {
  return (
    a.length === b.length &&
    a.every((n, i) => Math.abs(n - (b[i] ?? NaN)) < 1e-6)
  );
}

function expectNumbers(
  value: string | null | undefined,
  expected: number[],
  label: string,
): void {
  expect(
    isSame(numbers(value), expected),
    `${label}: drawn "${value}", expected numbers ${expected.join(" ")}`,
  ).toBe(true);
}

/** every one of the 12 shapes of the pose is drawn somewhere in `root` */
function expectPaths(
  root: Element,
  geometry: HandsGeometry,
  pose: Pose,
  label: string,
): void {
  const shapes = getHandShapes(geometry, pose);
  const expected = hands.flatMap((hand) => [
    shapes[hand].palm.path,
    ...fingers.map((finger) => shapes[hand].fingers[finger].path),
  ]);
  const drawn = [...root.querySelectorAll("path")].map((it) =>
    it.getAttribute("d"),
  );
  for (const path of expected) {
    expect(
      drawn.some((d) => isSame(numbers(d), numbers(path))),
      `${label}: no shape drawn as ${path}`,
    ).toBe(true);
  }
}

/** layers 1 and 2: the fill group and the outline mask */
function expectDrawn(
  container: Element,
  geometry: HandsGeometry,
  pose: Pose,
): void {
  const fill = container.querySelector('g[opacity="0.1"]');
  const outline = container.querySelector("rect.fill-sub");
  const id = /#([^)"']+)/.exec(outline?.getAttribute("mask") ?? "")?.[1];
  const mask = [...container.querySelectorAll("mask")].find((m) => m.id === id);
  if (fill === null || mask === undefined) throw new Error("no hands drawn");
  expectPaths(fill, geometry, pose, "fill layer");
  expectPaths(mask, geometry, pose, "outline layer");
}

function litFingers(container: Element): (string | null)[] {
  return [
    ...container.querySelectorAll('[data-ui-element="pressingFinger"]'),
  ].map((it) => it.getAttribute("data-finger"));
}

/** the pressing finger's stroke, outline, gradient ends and arrow */
function expectPressingFinger(
  container: Element,
  geometry: HandsGeometry,
  pose: Pose,
  { hand, finger, key }: Press,
): void {
  const name = `${hand} ${finger}`;
  const group = container.querySelector(`g[data-finger="${name}"]`);
  if (group === null) throw new Error(`no pressing finger "${name}"`);
  const { path, tip, knuckle } = getHandShapes(geometry, pose)[hand].fingers[
    finger
  ];

  const stroke = group.querySelector('path[stroke^="url("]');
  expectNumbers(stroke?.getAttribute("d"), numbers(path), `${name} stroke`);
  for (const color of ["white", "black"]) {
    const outline = group.querySelector(`mask path[stroke="${color}"]`);
    expectNumbers(
      outline?.getAttribute("d"),
      numbers(path),
      `${name} ${color} outline`,
    );
  }
  const gradient = group.querySelector("linearGradient");
  expectNumbers(
    ["x1", "y1", "x2", "y2"].map((it) => gradient?.getAttribute(it)).join(" "),
    [tip.x, tip.y, knuckle.x, knuckle.y],
    `${name} gradient ends`,
  );
  if (key === undefined) {
    const arrow = group.querySelector('[data-ui-element="shiftArrow"]');
    expectNumbers(
      arrow?.getAttribute("transform"),
      [tip.x, tip.y, 0.2],
      `${name} arrow`,
    );
  }
}

function glide(index: number): Glide {
  const found = glides[index];
  if (found === undefined) {
    throw new Error(
      `expected glide ${index + 1}, animate was called ${glides.length} times`,
    );
  }
  return found;
}

function frame(it: Glide, progress: number): void {
  it.state.progress = progress;
  it.params.onUpdate();
}

function renderHands(character?: string): {
  board: Board;
  container: HTMLElement;
  unmount: () => void;
  type: (next?: string) => void;
  restyle: (style: KeymapStyle, next?: string) => Board;
} {
  const first = boardOf();
  const [geometry, setGeometry] = createSignal(first.geometry);
  const [presses, setPresses] = createSignal(pressesOf(first, character));
  let board = first;
  const { container, unmount } = render(() => (
    <KeymapHands geometry={geometry()} presses={presses()} />
  ));
  return {
    board: first,
    container,
    unmount,
    type: (next) => void setPresses(pressesOf(board, next)),
    restyle: (style, next) => {
      board = boardOf(style);
      batch(() => {
        setGeometry(board.geometry);
        setPresses(pressesOf(board, next));
      });
      return board;
    },
  };
}

describe("KeymapHands glide", () => {
  beforeEach(() => {
    glides.length = 0;
    isMotionReduced = false;
    vi.stubGlobal("matchMedia", () => ({ matches: isMotionReduced }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("does not glide on mount: the hands are already on the key", () => {
    const { board, container } = renderHands("e");

    expect(glides).toHaveLength(0);
    expectDrawn(container, board.geometry, poseOf(board, "e"));
  });

  it("glides for 90 ms, slowing down, to the next key", () => {
    const { type } = renderHands();

    type("e");

    expect(glides).toHaveLength(1);
    expect(glide(0).state).toEqual({ progress: 0 });
    expect(glide(0).params).toMatchObject({
      progress: 1,
      duration: 90,
      ease: "out(2)",
    });
  });

  it("draws every shape part of the way, then exactly on the target", () => {
    const { board, container, type } = renderHands();
    const rest = poseOf(board);
    const target = poseOf(board, "T");

    type("T");
    expectDrawn(container, board.geometry, rest);

    for (const progress of [0.25, 0.5]) {
      frame(glide(0), progress);
      const pose = between(rest, target, progress);
      expectDrawn(container, board.geometry, pose);
      for (const press of pressesOf(board, "T")) {
        expectPressingFinger(container, board.geometry, pose, press);
      }
    }

    glide(0).params.onComplete();
    expectDrawn(container, board.geometry, target);
    for (const press of pressesOf(board, "T")) {
      expectPressingFinger(container, board.geometry, target, press);
    }
  });

  it("does not start the glide again on each frame", () => {
    const { type } = renderHands();

    type("e");
    frame(glide(0), 0.3);
    frame(glide(0), 0.6);
    glide(0).params.onComplete();

    expect(glides).toHaveLength(1);
  });

  it("switches the lit finger and the hole at once", () => {
    const { container, type } = renderHands("e");

    type("T");

    expect(litFingers(container)).toEqual(["left index", "right pinky"]);
    const holes = container.querySelectorAll(
      'g[data-finger="left index"] rect[fill="black"]',
    );
    expect(holes).toHaveLength(2);
    // the t key: centre (5, 0.5)
    for (const hole of holes) {
      expect(Number(hole.getAttribute("x"))).toBeCloseTo(4.5625);
      expect(Number(hole.getAttribute("y"))).toBeCloseTo(0.0625);
    }
  });

  it.for([undefined, ""])(
    "glides back to rest with no lit finger when the next character is %j",
    (next) => {
      const { board, container, type } = renderHands("e");
      const from = poseOf(board, "e");
      const rest = poseOf(board);

      type(next);

      expect(litFingers(container)).toEqual([]);
      expectDrawn(container, board.geometry, from);
      frame(glide(0), 0.5);
      expectDrawn(container, board.geometry, between(from, rest, 0.5));
      glide(0).params.onComplete();
      expectDrawn(container, board.geometry, rest);
    },
  );

  it("starts no new glide for the same character again", () => {
    const { type } = renderHands();

    type("e");
    type("e");
    frame(glide(0), 0.5);
    type("e");

    expect(glides).toHaveLength(1);
    expect(glide(0).pause).not.toHaveBeenCalled();
  });

  it("stops a running glide and goes on from where the hands are", () => {
    const { board, container, type } = renderHands();
    const halfway = between(poseOf(board), poseOf(board, "e"), 0.5);
    const target = poseOf(board, "i");

    type("e");
    frame(glide(0), 0.5);
    type("i");

    expect(glide(0).pause).toHaveBeenCalled();
    expect(glides).toHaveLength(2);
    expectDrawn(container, board.geometry, halfway);
    frame(glide(1), 0);
    expectDrawn(container, board.geometry, halfway);
    frame(glide(1), 0.5);
    expectDrawn(container, board.geometry, between(halfway, target, 0.5));
  });

  it("jumps when the keymap changes, stopping a running glide", () => {
    const { container, type, restyle } = renderHands();

    type("e");
    frame(glide(0), 0.5);
    const split = restyle("split", "e");

    expect(glide(0).pause).toHaveBeenCalled();
    expect(glides).toHaveLength(1);
    expectDrawn(container, split.geometry, poseOf(split, "e"));
  });

  it("jumps when the keymap and the next character change together", () => {
    const { container, type, restyle } = renderHands("e");

    const split = restyle("split", "T");

    expect(glides).toHaveLength(0);
    expectDrawn(container, split.geometry, poseOf(split, "T"));

    type("e");
    expect(glides).toHaveLength(1);
    frame(glide(0), 0.5);
    expectDrawn(
      container,
      split.geometry,
      between(poseOf(split, "T"), poseOf(split, "e"), 0.5),
    );
  });

  it("jumps without animating under reduced motion, stopping a running glide", () => {
    const { board, container, type } = renderHands();

    type("e");
    frame(glide(0), 0.5);
    isMotionReduced = true;
    type("i");

    expect(glide(0).pause).toHaveBeenCalled();
    expect(glides).toHaveLength(1);
    expectDrawn(container, board.geometry, poseOf(board, "i"));
  });

  it("asks for reduced motion at each glide, not only on mount", () => {
    isMotionReduced = true;
    const { board, container, type } = renderHands();

    type("e");
    expect(glides).toHaveLength(0);
    expectDrawn(container, board.geometry, poseOf(board, "e"));

    isMotionReduced = false;
    type("i");
    expect(glides).toHaveLength(1);
  });

  it("pauses the running glide when unmounted", () => {
    const { type, unmount } = renderHands();

    type("e");
    expect(glide(0).pause).not.toHaveBeenCalled();
    unmount();

    expect(glide(0).pause).toHaveBeenCalled();
    expect(glides).toHaveLength(1);
  });

  it("glides two pairs of hands independently", () => {
    const first = renderHands();
    const second = renderHands();
    const { board } = first;

    first.type("e");
    frame(glide(0), 0.5);
    second.type("i");

    expect(glide(0).pause).not.toHaveBeenCalled();
    frame(glide(1), 0.25);
    expectDrawn(
      first.container,
      board.geometry,
      between(poseOf(board), poseOf(board, "e"), 0.5),
    );
    expectDrawn(
      second.container,
      board.geometry,
      between(poseOf(board), poseOf(board, "i"), 0.25),
    );
  });

  it("glides inside a keymap while typing, and jumps when its style changes", () => {
    const [next, setNext] = createSignal("e");
    const [style, setStyle] = createSignal<KeymapStyle>("staggered");
    const { container } = render(() => (
      <Keymap
        layout={qwertyLayout as LayoutObject}
        layoutName="qwerty"
        style={style()}
        legendStyle="lowercase"
        shownKeys="minimal"
        scale={1}
        showHands
        nextCharacter={next()}
      />
    ));

    setNext("i");
    expect(glides).toHaveLength(1);

    setStyle("split");
    expect(glide(0).pause).toHaveBeenCalled();
    expect(glides).toHaveLength(1);
    const split = boardOf("split");
    expectDrawn(container, split.geometry, poseOf(split, "i"));
  });
});
