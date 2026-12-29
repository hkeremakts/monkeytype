import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsPage } from "../../../../src/ts/components/pages/settings/SettingsPage";
import { setConfigStore } from "../../../../src/ts/config/store";
import { __testing } from "../../../../src/ts/config/testing";

// no indexedDB in the test environment
vi.mock("../../../../src/ts/utils/file-storage", () => ({ default: {} }));

// buttons link through the router, and there is none around the page
vi.mock("../../../../src/ts/components/common/Button", () => ({
  Button: () => null,
}));

// only the order of the keymap settings matters: the settings themselves and
// the page's other parts are stubs
vi.mock(
  "../../../../src/ts/components/pages/settings/SearchableAutoSetting",
  () => ({
    SearchableAutoSetting: (props: { key: string }) => (
      <div data-setting={props.key}></div>
    ),
  }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/KeymapSize",
  () => ({ KeymapSize: () => <div data-setting="keymapSize"></div> }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/SearchableSetting",
  () => ({ SearchableSetting: () => null }),
);
vi.mock("../../../../src/ts/components/pages/settings/QuickNav", () => ({
  QuickNav: () => null,
}));
vi.mock("../../../../src/ts/components/pages/settings/SettingsSearch", () => ({
  SettingsSearch: () => null,
}));
vi.mock("../../../../src/ts/components/common/Advertisement", () => ({
  Advertisement: () => null,
}));
vi.mock("../../../../src/ts/components/core/hotkeys/CommandlineHotkey", () => ({
  CommandlineHotkey: () => null,
}));
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/AutoSwitchTheme",
  () => ({ AutoSwitchTheme: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/CustomBackground",
  () => ({ CustomBackground: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/CustomBackgroundFilters",
  () => ({ CustomBackgroundFilters: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/CustomLayoutfluid",
  () => ({ CustomLayoutfluid: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/CustomPolyglot",
  () => ({ CustomPolyglot: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/FontFamily",
  () => ({ FontFamily: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/Funbox",
  () => ({ Funbox: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/ImportExport",
  () => ({ ImportExport: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/KeymapLayout",
  () => ({ KeymapLayout: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/Language",
  () => ({ Language: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/Layout",
  () => ({ Layout: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/MaxLineWidth",
  () => ({ MaxLineWidth: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/MinAcc",
  () => ({ MinAcc: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/MinBurst",
  () => ({ MinBurst: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/MinSpeed",
  () => ({ MinSpeed: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/PaceCaret",
  () => ({ PaceCaret: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/Presets",
  () => ({ Presets: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/SoundVolume",
  () => ({ SoundVolume: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/Tags",
  () => ({ Tags: () => null }),
);
vi.mock(
  "../../../../src/ts/components/pages/settings/custom-setting/Theme",
  () => ({ Theme: () => null }),
);

function settingKeys(container: Element): (string | null)[] {
  return [...container.querySelectorAll("[data-setting]")].map((it) =>
    it.getAttribute("data-setting"),
  );
}

describe("settings page: keymap fingers", () => {
  beforeEach(() => {
    __testing.replaceConfig({ keymapMode: "static" });
  });
  afterEach(() => cleanup());

  it("shows keymap fingers right after keymap size", () => {
    const keys = settingKeys(render(() => <SettingsPage />).container);

    expect(keys).toContain("keymapSize");
    expect(keys[keys.indexOf("keymapSize") + 1]).toBe("keymapFingers");
  });

  it("hides keymap fingers while the keymap is off", () => {
    const { container } = render(() => <SettingsPage />);

    setConfigStore("keymapMode", "off");

    expect(settingKeys(container)).not.toContain("keymapFingers");
  });
});
