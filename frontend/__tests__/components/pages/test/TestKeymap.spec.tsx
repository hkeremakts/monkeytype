// states/test loads the keymap layout on import: read it from disk
import "../../../__harness__/mock-static";
import { KeymapStyle } from "@monkeytype/schemas/configs";
import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TestKeymap } from "../../../../src/ts/components/pages/test/TestKeymap";
import { setConfigStore } from "../../../../src/ts/config/store";
import { __testing } from "../../../../src/ts/config/testing";
import { highlightKeymapKey } from "../../../../src/ts/states/test";
import { getTheme } from "../../../../src/ts/theme/state";

vi.mock("../../../../src/ts/components/pages/test/keymap-look", async () => {
  const { getConfig } = await import("../../../../src/ts/config/store");
  const layout = (await import("../../../../static/layouts/qwerty.json"))
    .default;
  return {
    getKeymapLookFromConfig: () => ({
      layout,
      layoutName: "qwerty",
      style: getConfig.keymapStyle,
      legendStyle: "lowercase",
      shownKeys: getConfig.keymapKeys,
      scale: getConfig.keymapSize,
    }),
  };
});

function svgCount(container: Element): number {
  return container.querySelectorAll('svg[data-ui-element="keymapHands"]')
    .length;
}

describe("TestKeymap hands", () => {
  beforeEach(() => {
    __testing.replaceConfig({ keymapMode: "next", keymapFingers: true });
  });
  afterEach(() => cleanup());

  it("shows the hands in next mode with keymap fingers on", () => {
    const { container } = render(() => <TestKeymap />);

    expect(svgCount(container)).toBe(1);
  });

  it("shows no hands with keymap fingers off", () => {
    setConfigStore("keymapFingers", false);
    const { container } = render(() => <TestKeymap />);

    expect(svgCount(container)).toBe(0);
  });

  it.for(["off", "static", "react", "live"] as const)(
    "shows no hands in %s mode, and they return with next",
    (mode) => {
      const { container } = render(() => <TestKeymap />);

      setConfigStore("keymapMode", mode);
      expect(svgCount(container)).toBe(0);
      setConfigStore("keymapMode", "next");
      expect(svgCount(container)).toBe(1);
    },
  );

  it.for(["steno", "steno_matrix"] as KeymapStyle[])(
    "shows no hands for the %s style",
    (style) => {
      setConfigStore("keymapStyle", style);
      const { container } = render(() => <TestKeymap />);

      expect(svgCount(container)).toBe(0);
    },
  );

  it("shows one pair of hands after turning the setting off and on", () => {
    const { container } = render(() => <TestKeymap />);

    setConfigStore("keymapFingers", false);
    expect(svgCount(container)).toBe(0);
    setConfigStore("keymapFingers", true);
    expect(svgCount(container)).toBe(1);
  });
});

describe("TestKeymap size", () => {
  beforeEach(() => {
    __testing.replaceConfig({ keymapMode: "next", keymapFingers: true });
  });
  afterEach(() => cleanup());

  /** the zoom on the widest screens, where the cap is far away */
  function zoom(container: Element): number {
    const keys = container.querySelector<HTMLElement>(
      '[data-ui-element="keymap"] > div',
    );
    return Number(keys?.style.getPropertyValue("--kb-zoom-2xl"));
  }

  it("draws the keymap larger while the hands show", () => {
    const { container } = render(() => <TestKeymap />);

    expect(zoom(container)).toBeCloseTo(1.8);
    setConfigStore("keymapFingers", false);
    expect(zoom(container)).toBe(1);
  });

  it("still follows the keymap size with the hands", () => {
    setConfigStore("keymapSize", 0.5);
    const { container } = render(() => <TestKeymap />);

    expect(zoom(container)).toBeCloseTo(0.9);
    setConfigStore("keymapSize", 1.5);
    expect(zoom(container)).toBeCloseTo(2.7);
  });

  it("keeps the size where the hands never show", () => {
    setConfigStore("keymapStyle", "steno");
    const { container } = render(() => <TestKeymap />);

    expect(zoom(container)).toBe(1);
  });
});

function fingers(container: Element): (string | null)[] {
  return [
    ...container.querySelectorAll('[data-ui-element="pressingFinger"]'),
  ].map((it) => it.getAttribute("data-finger"));
}

function colorOf(value: string): string {
  const hex = /^#(..)(..)(..)$/.exec(value.trim());
  if (hex !== null) {
    return hex
      .slice(1)
      .map((it) => parseInt(it, 16))
      .join();
  }
  return (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).join();
}

/** how many keys are filled with the main colour */
function filledKeys(container: Element): number {
  const keys = container.querySelectorAll<HTMLElement>(
    '[data-ui-element="keymap"] > div > div > div',
  );
  return [...keys].filter(
    (key) =>
      colorOf(key.style.getPropertyValue("--keybgcolor")) ===
      colorOf(getTheme().main),
  ).length;
}

describe("TestKeymap next character", () => {
  beforeEach(() => {
    // reduced motion: no glide between keys
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    __testing.replaceConfig({
      keymapMode: "next",
      keymapFingers: true,
      mode: "time",
    });
    highlightKeymapKey("e");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("presses the next key and follows it", () => {
    const { container } = render(() => <TestKeymap />);

    expect(fingers(container)).toEqual(["left middle"]);
    highlightKeymapKey("T");
    expect(fingers(container)).toEqual(["left index", "right pinky"]);
    highlightKeymapKey("");
    expect(fingers(container)).toEqual(["right thumb"]);
  });

  it("presses nothing outside next mode", () => {
    const { container } = render(() => <TestKeymap />);

    setConfigStore("keymapMode", "static");

    expect(fingers(container)).toEqual([]);
  });

  it("has no next key and no lit key in zen while the hands show", async () => {
    setConfigStore("mode", "zen");
    const { container } = render(() => <TestKeymap />);

    expect(svgCount(container)).toBe(1);
    expect(fingers(container)).toEqual([]);
    expect(filledKeys(container)).toBe(0);

    setConfigStore("mode", "time");
    expect(fingers(container)).toEqual(["left middle"]);
    await vi.waitFor(() => expect(filledKeys(container)).toBe(1));

    setConfigStore("mode", "zen");
    expect(fingers(container)).toEqual([]);
    await vi.waitFor(() => expect(filledKeys(container)).toBe(0));
  });

  it("keeps the last key lit in zen with the hands off", () => {
    __testing.replaceConfig({
      keymapMode: "next",
      keymapFingers: false,
      mode: "zen",
    });
    const { container } = render(() => <TestKeymap />);

    expect(filledKeys(container)).toBe(1);
  });
});
