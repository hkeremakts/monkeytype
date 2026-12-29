import { KeymapStyle } from "@monkeytype/schemas/configs";
import { LayoutObject } from "@monkeytype/schemas/layouts";
import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as HandsGeometryModule from "../../../../src/ts/components/common/keymap/handsGeometry";

import {
  getHandsGeometry,
  placeKeys,
} from "../../../../src/ts/components/common/keymap/handsGeometry";
import {
  Keymap,
  KeymapProps,
} from "../../../../src/ts/components/common/keymap/Keymap";
import { convertLayoutToKeymap } from "../../../../src/ts/components/common/keymap/keymapConverter";
import { getTheme } from "../../../../src/ts/theme/state";
import qwertyLayout from "../../../../static/layouts/qwerty.json";

// counted: typing must not place the keys and hands again
vi.mock(
  "../../../../src/ts/components/common/keymap/handsGeometry",
  async (importOriginal) => {
    const original = await importOriginal<typeof HandsGeometryModule>();
    return {
      ...original,
      placeKeys: vi.fn(original.placeKeys),
      getHandsGeometry: vi.fn(original.getHandsGeometry),
    };
  },
);

const look: KeymapProps = {
  layout: qwertyLayout as LayoutObject,
  layoutName: "qwerty",
  style: "staggered",
  legendStyle: "lowercase",
  shownKeys: "minimal",
  scale: 1,
};

function renderKeymap(props: Partial<KeymapProps> = {}): HTMLElement {
  return render(() => <Keymap {...look} {...props} />).container;
}

function handsOf(container: Element): SVGSVGElement[] {
  return [
    ...container.querySelectorAll<SVGSVGElement>(
      'svg[data-ui-element="keymapHands"]',
    ),
  ];
}

function zoomed(container: Element): HTMLElement {
  return container.querySelector('[data-ui-element="keymap"]')
    ?.firstElementChild as HTMLElement;
}

function hands(props: Partial<KeymapProps> = {}): SVGSVGElement {
  const [svg] = handsOf(renderKeymap({ showHands: true, ...props }));
  if (svg === undefined) throw new Error("no svg with keymapHands drawn");
  return svg;
}

/** an inherited presentation attribute */
function inherited(el: Element, name: string): string | null | undefined {
  return el.closest(`[${name}]`)?.getAttribute(name);
}

/** colour set by attribute or by Tailwind class, on the element or a parent */
function hasPaint(
  el: Element,
  kind: "fill" | "stroke",
  color: string,
): boolean {
  for (let it: Element | null = el; it !== null; it = it.parentElement) {
    if (it.classList.contains(`${kind}-${color}`)) return true;
    const attribute = it.getAttribute(kind);
    if (attribute !== null) return attribute === color;
    if ([...it.classList].some((c) => c.startsWith(`${kind}-`))) return false;
  }
  return false;
}

function byMaskRef(svg: Element, el: Element): Element {
  const id = /url\(["']?#([^)"']+)/.exec(el.getAttribute("mask") ?? "")?.[1];
  const mask = [...svg.querySelectorAll("defs mask")].find((m) => m.id === id);
  if (mask === undefined) throw new Error(`no mask in defs with id ${id}`);
  return mask;
}

/** the group holding everything visible */
function fadedGroup(svg: Element): Element {
  const visible = [...svg.children].filter((it) => it.tagName !== "defs");
  expect(visible.map((it) => it.tagName)).toEqual(["g"]);
  return visible[0] as Element;
}

/** fill layer and outline layer */
function layers(svg: Element): { fill: Element; outline: Element } {
  const [fill, outline] = [...fadedGroup(svg).children];
  if (fill === undefined || outline === undefined) {
    throw new Error("expected the fill group and the outline rect");
  }
  return { fill, outline };
}

function expectArea(el: Element): void {
  expect(Number(el.getAttribute("x")), "x").toBeCloseTo(-2);
  expect(Number(el.getAttribute("y")), "y").toBeCloseTo(-1);
  expect(Number(el.getAttribute("width")), "width").toBeCloseTo(16.5);
  expect(Number(el.getAttribute("height")), "height").toBeCloseTo(7.5);
}

function viewBox(svg: Element | undefined): number[] {
  return (svg?.getAttribute("viewBox") ?? "").split(/[ ,]+/).map(Number);
}

describe("Keymap hands", () => {
  afterEach(() => cleanup());

  describe("without showHands", () => {
    it("draws no hands and leaves the DOM as it was", () => {
      const unset = renderKeymap();
      const off = renderKeymap({ showHands: false });

      expect(handsOf(unset)).toHaveLength(0);
      expect(handsOf(off)).toHaveLength(0);
      expect(off.innerHTML).toBe(unset.innerHTML);
      expect(zoomed(unset).classList.contains("relative")).toBe(false);
      for (const child of zoomed(unset).children) {
        expect(child.tagName).toBe("DIV");
      }
    });
  });

  describe("with showHands", () => {
    it("draws one svg last inside the zoomed element, made relative", () => {
      const container = renderKeymap({ showHands: true });
      const svgs = handsOf(container);

      expect(svgs).toHaveLength(1);
      expect(zoomed(container).lastElementChild).toBe(svgs[0]);
      expect(zoomed(container).classList.contains("relative")).toBe(true);
    });

    it.for(["steno", "steno_matrix"] as KeymapStyle[])(
      "draws no hands for %s",
      (style) => {
        const container = renderKeymap({ showHands: true, style });

        expect(handsOf(container)).toHaveLength(0);
        expect(zoomed(container).classList.contains("relative")).toBe(false);
      },
    );

    it("never catches the mouse, is hidden from screen readers", () => {
      const svg = hands();

      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.classList.contains("pointer-events-none")).toBe(true);
      expect(svg.classList.contains("absolute")).toBe(true);
    });

    it("lies over the keys at 2rem per key unit", () => {
      const svg = hands();

      expect(viewBox(svg)).toEqual([-2, -1, 16.5, 7.5]);
      expect(svg.style.left).toBe("-4rem");
      expect(svg.style.top).toBe("-2rem");
      expect(svg.style.width).toBe("33rem");
      expect(svg.style.height).toBe("15rem");
    });

    it("follows the drawn rows", () => {
      const [shownKeys, setShownKeys] =
        createSignal<KeymapProps["shownKeys"]>("minimal");
      const { container } = render(() => (
        <Keymap {...look} shownKeys={shownKeys()} showHands />
      ));
      const height = (): number | undefined =>
        viewBox(handsOf(container)[0])[3];

      expect(height()).toBeCloseTo(7.5);
      setShownKeys("minimal_numrow");
      expect(height()).toBeCloseTo(8.5);
      setShownKeys("full");
      expect(height()).toBeCloseTo(8.5);
      expect(handsOf(container)).toHaveLength(1);
    });

    it("counts the top row of layouts that show it", () => {
      const svg = hands({
        layout: { ...(qwertyLayout as LayoutObject), keymapShowTopRow: true },
      });

      expect(viewBox(svg)[3]).toBeCloseTo(8.5);
    });

    it("gives one svg after off and on again, none for steno", () => {
      const [show, setShow] = createSignal(true);
      const [style, setStyle] = createSignal<KeymapStyle>("staggered");
      const { container } = render(() => (
        <Keymap {...look} style={style()} showHands={show()} />
      ));

      setShow(false);
      expect(handsOf(container)).toHaveLength(0);
      expect(zoomed(container).classList.contains("relative")).toBe(false);
      setShow(true);
      setShow(true);
      expect(handsOf(container)).toHaveLength(1);
      setStyle("steno");
      expect(handsOf(container)).toHaveLength(0);
      setStyle("split");
      expect(handsOf(container)).toHaveLength(1);
    });

    it("fades out with a vertical white to black mask", () => {
      const svg = hands();
      const mask = byMaskRef(svg, fadedGroup(svg));
      const gradient = svg.querySelector("defs linearGradient");

      expect(gradient?.getAttribute("gradientUnits")).toBe("userSpaceOnUse");
      expect(gradient?.getAttribute("x1")).toBe(gradient?.getAttribute("x2"));
      expect(Number(gradient?.getAttribute("y1"))).toBeCloseTo(4.2);
      expect(Number(gradient?.getAttribute("y2"))).toBeCloseTo(6.5);
      expect(
        [...(gradient?.querySelectorAll("stop") ?? [])].map((stop) =>
          stop.getAttribute("stop-color"),
        ),
      ).toEqual(["white", "black"]);
      const rect = mask.querySelector("rect");
      expect(rect?.getAttribute("fill")).toBe(`url(#${gradient?.id})`);
      expectArea(rect as Element);
    });

    it("limits every mask to the area", () => {
      const masks = [...hands().querySelectorAll("mask")];

      expect(masks).toHaveLength(2);
      for (const mask of masks) {
        expect(mask.closest("defs")).not.toBeNull();
        expect(mask.getAttribute("maskUnits")).toBe("userSpaceOnUse");
        expectArea(mask);
      }
    });

    it("fills all 12 shapes as one group in the sub colour at 0.1", () => {
      const { fill } = layers(hands());
      const paths = [...fill.querySelectorAll("path")];

      expect(fill.tagName).toBe("g");
      expect(fill.getAttribute("opacity")).toBe("0.1");
      expect(paths).toHaveLength(12);
      for (const path of paths) {
        expect(path.getAttribute("opacity")).toBeNull();
        expect(hasPaint(path, "stroke", "sub"), "stroke-sub").toBe(true);
        expect(inherited(path, "stroke-linecap")).toBe("round");
        expect(inherited(path, "stroke-linejoin")).toBe("round");
      }
      const palms = paths.filter((p) => p.getAttribute("d")?.includes("Z"));
      expect(palms).toHaveLength(2);
      for (const palm of palms) {
        expect(hasPaint(palm, "fill", "sub"), "palm fill-sub").toBe(true);
        expect(Number(palm.getAttribute("stroke-width"))).toBeCloseTo(0.74);
      }
      for (const finger of paths.filter((p) => !palms.includes(p))) {
        expect(
          hasPaint(finger, "fill", "none"),
          "finger must not be filled",
        ).toBe(true);
      }
    });

    it("outlines the hands in the sub colour at 0.75", () => {
      const svg = hands();
      const { fill, outline } = layers(svg);

      expect(outline.tagName).toBe("rect");
      expect(outline.getAttribute("opacity")).toBe("0.75");
      expect(hasPaint(outline, "fill", "sub"), "rect fill-sub").toBe(true);
      expectArea(outline);

      const shapes = [...fill.querySelectorAll("path")];
      const paths = [...byMaskRef(svg, outline).querySelectorAll("path")];
      expect(paths).toHaveLength(24);
      paths.forEach((path, i) => {
        const isWider = i < 12;
        const color = isWider ? "white" : "black";
        const shape = shapes[i % 12] as SVGPathElement;
        const d = shape.getAttribute("d");

        expect(path.getAttribute("d")).toBe(d);
        expect(Number(path.getAttribute("stroke-width"))).toBeCloseTo(
          Number(shape.getAttribute("stroke-width")) + (isWider ? 0.07 : -0.07),
        );
        expect(hasPaint(path, "stroke", color), `stroke ${color}`).toBe(true);
        expect(
          hasPaint(path, "fill", d?.includes("Z") === true ? color : "none"),
          "mask fill",
        ).toBe(true);
        expect(inherited(path, "stroke-linecap")).toBe("round");
        expect(inherited(path, "stroke-linejoin")).toBe("round");
      });
    });

    it("takes its colours from the theme only", () => {
      const svg = hands();

      expect(svg.outerHTML).not.toMatch(/rgb\(|(fill|stroke|color)[=:]\W*#/);
      for (const el of fadedGroup(svg).querySelectorAll("*")) {
        expect(el.outerHTML).not.toMatch(/white|black/);
      }
    });

    it("shares no id between two keymaps", () => {
      const { container } = render(() => (
        <>
          <Keymap {...look} showHands />
          <Keymap {...look} showHands />
        </>
      ));
      const ids = [...container.querySelectorAll("svg [id]")].map(
        (it) => it.id,
      );

      expect(handsOf(container)).toHaveLength(2);
      expect(ids.length).toBeGreaterThanOrEqual(6);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });
});

function fingerGroups(container: Element): SVGGElement[] {
  return [
    ...container.querySelectorAll<SVGGElement>(
      'g[data-ui-element="pressingFinger"]',
    ),
  ];
}

function fingerNames(container: Element): (string | null)[] {
  return fingerGroups(container).map((it) => it.getAttribute("data-finger"));
}

function groupOf(container: Element, name: string): SVGGElement {
  const group = fingerGroups(container).find(
    (it) => it.getAttribute("data-finger") === name,
  );
  if (group === undefined) throw new Error(`no pressing finger "${name}"`);
  return group;
}

/** the element a `url(#id)` attribute points at */
function byUrl(root: Element, value: string | null | undefined): Element {
  const id = /url\(["']?#([^)"']+)/.exec(value ?? "")?.[1];
  const found = [...root.querySelectorAll("[id]")].find((it) => it.id === id);
  if (found === undefined) throw new Error(`nothing in the svg for "${value}"`);
  return found;
}

function numbers(value: string | null | undefined): number[] {
  return (value?.match(/-?(\d+\.?\d*|\.\d+)(e-?\d+)?/g) ?? []).map(Number);
}

function expectNumbers(
  value: string | null | undefined,
  expected: number[],
  label: string,
): void {
  const actual = numbers(value);
  expect(actual.length, `${label}: "${value}"`).toBe(expected.length);
  expected.forEach((number, i) => {
    expect(actual[i], `${label}: number ${i} of "${value}"`).toBeCloseTo(
      number,
    );
  });
}

function attributesOf(el: Element, names: string[]): string {
  return names.map((name) => el.getAttribute(name)).join(" ");
}

/** the finger itself: the gradient stroke and the outline rect */
function partsOf(
  svg: Element,
  name: string,
): {
  group: SVGGElement;
  stroke: Element;
  ring: Element;
  gradient: Element;
  strokeMask: Element;
  ringMask: Element;
} {
  const group = groupOf(svg, name);
  const stroke = group.querySelector('path[stroke^="url("]');
  const ring = group.querySelector('rect[fill^="url("]');
  if (stroke === null) {
    throw new Error(`${name}: no path stroked with a gradient`);
  }
  if (ring === null) throw new Error(`${name}: no rect filled with a gradient`);
  return {
    group,
    stroke,
    ring,
    gradient: byUrl(svg, stroke.getAttribute("stroke")),
    strokeMask: byUrl(svg, stroke.closest("[mask]")?.getAttribute("mask")),
    ringMask: byUrl(svg, ring.getAttribute("mask")),
  };
}

const blackRects = (mask: Element): Element[] => [
  ...mask.querySelectorAll('rect[fill="black"]'),
];

function colorOf(value: string): string {
  const hex = /^#(..)(..)(..)$/.exec(value.trim());
  if (hex !== null) {
    return hex
      .slice(1)
      .map((it) => parseInt(it, 16))
      .join();
  }
  return numbers(value).slice(0, 3).join();
}

/** codes of the keys filled with the main colour, in drawing order */
function filledCodes(
  container: Element,
  props: Partial<KeymapProps> = {},
): (string | undefined)[] {
  const { layout, style, shownKeys } = { ...look, ...props };
  const placed = placeKeys(
    convertLayoutToKeymap(layout, {
      keymapStyle: style,
      showAllKeys: shownKeys === "full",
    }),
    shownKeys === "full",
  );
  const drawn = [
    ...zoomed(container).querySelectorAll<HTMLElement>(":scope > div > div"),
  ];
  expect(drawn.length, "count of drawn keys").toBe(placed.length);
  return placed
    .filter(
      (_, i) =>
        colorOf(drawn[i]?.style.getPropertyValue("--keybgcolor") ?? "") ===
        colorOf(getTheme().main),
    )
    .map((key) => key.code);
}

describe("Keymap pressing fingers", () => {
  beforeEach(() => {
    // reduced motion: no glide between keys
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.for([undefined, ""])(
    "rests both hands and fills no key when the next character is %j",
    (nextCharacter) => {
      const container = renderKeymap({ showHands: true, nextCharacter });

      expect(handsOf(container)).toHaveLength(1);
      expect(fingerGroups(container)).toHaveLength(0);
      expect(filledCodes(container)).toEqual([]);
    },
  );

  it.for(["é", "\uD83D", "\n", "Tab"])(
    "rests both hands and lights no shift for %j",
    (nextCharacter) => {
      const container = renderKeymap({ showHands: true, nextCharacter });

      expect(fingerGroups(container)).toHaveLength(0);
      expect(filledCodes(container)).toEqual([]);
    },
  );

  it.for(["7", "!"])(
    "rests both hands for %s with the number row hidden",
    (nextCharacter) => {
      const container = renderKeymap({ showHands: true, nextCharacter });

      expect(fingerGroups(container)).toHaveLength(0);
    },
  );

  it("adds nothing without showHands", () => {
    const unset = renderKeymap();
    const given = renderKeymap({ nextCharacter: "T" });

    expect(fingerGroups(given)).toHaveLength(0);
    expect(given.innerHTML).toBe(unset.innerHTML);
  });

  it.for(["steno", "steno_matrix"] as KeymapStyle[])(
    "shows no finger and fills no key for %s",
    (style) => {
      const props = { style, nextCharacter: "e" };
      const container = renderKeymap({ showHands: true, ...props });

      expect(fingerGroups(container)).toHaveLength(0);
      expect(filledCodes(container, props)).toEqual([]);
    },
  );

  it("draws one group for the finger of the next key, after layers 1 and 2", () => {
    const svg = hands({ nextCharacter: "e" });
    const children = [...fadedGroup(svg).children];

    expect(fingerNames(svg)).toEqual(["left middle"]);
    expect(children.map((it) => it.tagName)).toEqual(["g", "rect", "g"]);
    expect(children[2]).toBe(groupOf(svg, "left middle"));
  });

  it("draws the character's finger first, then shift's", () => {
    const svg = hands({ nextCharacter: "T" });

    expect(fingerNames(svg)).toEqual(["left index", "right pinky"]);
    expect(fadedGroup(svg).children).toHaveLength(4);
  });

  it("works the same with blank legends", () => {
    const svg = hands({ nextCharacter: "T", legendStyle: "blank" });

    expect(fingerNames(svg)).toEqual(["left index", "right pinky"]);
  });

  it("strokes the finger's path, reaching for the key, with its own width", () => {
    const svg = hands({ nextCharacter: "e" });
    const { stroke } = partsOf(svg, "left middle");

    expectNumbers(
      stroke.getAttribute("d"),
      [2.87, 3.48, 2.9064, 1.6944, 3, 0.6],
      "finger path",
    );
    expect(Number(stroke.getAttribute("stroke-width"))).toBeCloseTo(0.82);
    expect(inherited(stroke, "stroke-linecap")).toBe("round");
    expect(hasPaint(stroke, "fill", "none"), "not filled").toBe(true);
  });

  it("keeps the pressing fingers in layers 1 and 2, in the new pose", () => {
    const svg = hands({ nextCharacter: "e" });
    const { fill, outline } = layers(svg);
    const paths = [...fill.querySelectorAll("path")];
    const d = partsOf(svg, "left middle").stroke.getAttribute("d");

    expect(paths).toHaveLength(12);
    expect(paths.map((it) => it.getAttribute("d"))).toContain(d);
    expect(byMaskRef(svg, outline).querySelectorAll("path")).toHaveLength(24);
  });

  it("colours the finger in the main colour, fading from tip to knuckle", () => {
    const svg = hands({ nextCharacter: "e" });
    const { gradient, ring } = partsOf(svg, "left middle");

    expect(gradient.tagName).toBe("linearGradient");
    expect(gradient.getAttribute("gradientUnits")).toBe("userSpaceOnUse");
    expectNumbers(
      attributesOf(gradient, ["x1", "y1", "x2", "y2"]),
      [3, 0.6, 2.87, 3.48],
      "gradient from tip to knuckle",
    );
    const stops = [...gradient.querySelectorAll("stop")];
    expect(
      stops.map((it) => parseFloat(it.getAttribute("offset") ?? "")),
    ).toEqual([0.35, 1]);
    expect(Number(stops[0]?.getAttribute("stop-opacity") ?? 1)).toBe(1);
    expect(stops[1]?.getAttribute("stop-opacity")).toBe("0");
    for (const stop of stops) {
      expect(stop.getAttribute("stop-color")).toBe("currentColor");
      expect(stop.closest(".text-main"), "class text-main").not.toBeNull();
    }
    expect(byUrl(svg, ring.getAttribute("fill"))).toBe(gradient);
  });

  it("draws the stroke at 0.4, masked by the area without the key", () => {
    const svg = hands({ nextCharacter: "e" });
    const { stroke, strokeMask } = partsOf(svg, "left middle");
    const white = strokeMask.querySelector('rect[fill="white"]');

    expect(stroke.closest("g[opacity]")?.getAttribute("opacity")).toBe("0.4");
    expect(white).not.toBeNull();
    expectArea(white as Element);
    expectArea(strokeMask);
    expect(strokeMask.getAttribute("maskUnits")).toBe("userSpaceOnUse");
    expect(blackRects(strokeMask)).toHaveLength(1);
  });

  it("outlines the finger at full opacity, without the key", () => {
    const svg = hands({ nextCharacter: "e" });
    const { ring, ringMask, stroke } = partsOf(svg, "left middle");
    const paths = [...ringMask.querySelectorAll("path")];

    expectArea(ring);
    expect(ring.closest("g[opacity='0.4']")).toBeNull();
    expect(ring.getAttribute("opacity") ?? "1").toBe("1");
    expectArea(ringMask);
    expect(ringMask.getAttribute("maskUnits")).toBe("userSpaceOnUse");
    expect(paths.map((it) => it.getAttribute("d"))).toEqual([
      stroke.getAttribute("d"),
      stroke.getAttribute("d"),
    ]);
    expect(Number(paths[0]?.getAttribute("stroke-width"))).toBeCloseTo(0.89);
    expect(Number(paths[1]?.getAttribute("stroke-width"))).toBeCloseTo(0.75);
    expect(paths.map((it) => it.getAttribute("stroke"))).toEqual([
      "white",
      "black",
    ]);
    expect(blackRects(ringMask)).toHaveLength(1);
  });

  it("cuts a rounded box 0.0625 inside the pressed key out of both masks", () => {
    const svg = hands({ nextCharacter: "e" });
    const { strokeMask, ringMask } = partsOf(svg, "left middle");

    for (const mask of [strokeMask, ringMask]) {
      const [hole] = blackRects(mask) as [Element];
      expectNumbers(
        attributesOf(hole, ["x", "y", "width", "height", "rx"]),
        [2.5625, 0.0625, 0.875, 0.875, 0.15],
        "hole",
      );
    }
  });

  it("turns the hole with the key", () => {
    const svg = hands({ style: "alice", nextCharacter: "b" });
    const { strokeMask } = partsOf(svg, "left index");
    const [hole] = blackRects(strokeMask) as [Element];
    const rows = convertLayoutToKeymap(look.layout, {
      keymapStyle: "alice",
      showAllKeys: false,
    });
    const key = placeKeys(rows, false).find((it) => it.code === "KeyB");

    expect(hole.getAttribute("transform")).toMatch(/^rotate\(/);
    expectNumbers(
      hole.getAttribute("transform"),
      [key?.rotation ?? NaN, 4.95, 3.35],
      "rotation around the key centre",
    );
  });

  it("shows an arrow on the tip when the shift key is not drawn", () => {
    const svg = hands({ nextCharacter: "T" });
    const arrows = [...svg.querySelectorAll('[data-ui-element="shiftArrow"]')];
    const { group, strokeMask, ringMask } = partsOf(svg, "right pinky");
    const [arrow] = arrows as [Element];

    expect(arrows).toHaveLength(1);
    expect(group.contains(arrow)).toBe(true);
    expect(arrow.getAttribute("d")).toBe("M0 -1.1L1.1 0H.5V.9H-.5V0H-1.1Z");
    expect(arrow.getAttribute("transform")).toMatch(
      /^translate\(.*\)\s*scale\(/,
    );
    expectNumbers(
      arrow.getAttribute("transform"),
      [12.25, 2.6, 0.2],
      "arrow at the tip",
    );
    expect(hasPaint(arrow, "fill", "main"), "fill-main").toBe(true);
    expect(hasPaint(arrow, "stroke", "main"), "stroke-main").toBe(true);
    expect(arrow.getAttribute("stroke-width")).toBe("0.25");
    expect(inherited(arrow, "stroke-linejoin")).toBe("round");
    expect(blackRects(strokeMask), "no hole without a key").toHaveLength(0);
    expect(blackRects(ringMask), "no hole without a key").toHaveLength(0);
  });

  it.for([
    { nextCharacter: "e", filled: ["KeyE"] },
    { nextCharacter: "T", filled: ["KeyT"] },
  ])(
    "fills the pressed key for $nextCharacter",
    ({ nextCharacter, filled }) => {
      const container = renderKeymap({ showHands: true, nextCharacter });

      expect(filledCodes(container)).toEqual(filled);
    },
  );

  it("lights a drawn shift key, with a hole and no arrow", () => {
    const props = { shownKeys: "full" as const, nextCharacter: "T" };
    const container = renderKeymap({ showHands: true, ...props });

    expect(filledCodes(container, props)).toEqual(["KeyT", "ShiftRight"]);
    expect(
      container.querySelector('[data-ui-element="shiftArrow"]'),
    ).toBeNull();
    const [svg] = handsOf(container) as [SVGSVGElement];
    expect(blackRects(partsOf(svg, "right pinky").strokeMask)).toHaveLength(1);
  });

  it("lights only the left shift key on the full matrix, the right hand shows the arrow", () => {
    const props = { style: "matrix" as const, shownKeys: "full" as const };
    const left = renderKeymap({
      showHands: true,
      ...props,
      nextCharacter: "P",
    });
    const right = renderKeymap({
      showHands: true,
      ...props,
      nextCharacter: "T",
    });

    expect(filledCodes(left, props).sort()).toEqual(["KeyP", "ShiftLeft"]);
    expect(left.querySelector('[data-ui-element="shiftArrow"]')).toBeNull();
    expect(filledCodes(right, props)).toEqual(["KeyT"]);
    expect(
      right.querySelector('[data-ui-element="shiftArrow"]'),
    ).not.toBeNull();
  });

  it("follows the next character at once, resting the pinky and darkening shift", async () => {
    const [next, setNext] = createSignal<string | undefined>("T");
    const { container } = render(() => (
      <Keymap {...look} shownKeys="full" nextCharacter={next()} showHands />
    ));
    const full = { shownKeys: "full" as const };
    const [svg] = handsOf(container);

    setNext("e");
    expect(fingerNames(container)).toEqual(["left middle"]);
    await vi.waitFor(() => {
      expect(filledCodes(container, full)).toEqual(["KeyE"]);
    });

    setNext("e");
    expect(fingerNames(container)).toEqual(["left middle"]);
    expect(handsOf(container)).toEqual([svg]);

    setNext(undefined);
    expect(fingerNames(container)).toEqual([]);
    await vi.waitFor(() => {
      expect(filledCodes(container, full)).toEqual([]);
    });
  });

  it("does not place the keys or hands again when only the next character changes", () => {
    const [next, setNext] = createSignal("e");
    render(() => <Keymap {...look} nextCharacter={next()} showHands />);
    const placed = vi.mocked(placeKeys).mock.calls.length;
    const measured = vi.mocked(getHandsGeometry).mock.calls.length;

    setNext("T");
    setNext(" ");

    expect(vi.mocked(placeKeys).mock.calls.length).toBe(placed);
    expect(vi.mocked(getHandsGeometry).mock.calls.length).toBe(measured);
  });

  it("shares no id between fingers or between two keymaps", () => {
    const { container } = render(() => (
      <>
        <Keymap {...look} nextCharacter="T" showHands />
        <Keymap {...look} nextCharacter="T" showHands />
      </>
    ));
    const ids = [...container.querySelectorAll("svg [id]")].map((it) => it.id);

    expect(fingerGroups(container)).toHaveLength(4);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
