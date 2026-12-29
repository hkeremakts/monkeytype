import { KeymapStyle } from "@monkeytype/schemas/configs";
import { LayoutObject } from "@monkeytype/schemas/layouts";
import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import {
  Keymap,
  KeymapProps,
} from "../../../../src/ts/components/common/keymap/Keymap";
import qwertyLayout from "../../../../static/layouts/qwerty.json";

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
