// states/test loads the keymap layout on import: read it from disk
import "../../../__harness__/mock-static";
import { KeymapStyle } from "@monkeytype/schemas/configs";
import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TestKeymap } from "../../../../src/ts/components/pages/test/TestKeymap";
import { setConfigStore } from "../../../../src/ts/config/store";
import { __testing } from "../../../../src/ts/config/testing";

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
      scale: 1,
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
