// states/test loads the keymap layout on import: read it from disk
import "../__harness__/mock-static";
import { contract } from "@monkeytype/contracts";
import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { commands } from "../../src/ts/commandline/lists";
import { Advertisement } from "../../src/ts/components/common/Advertisement";
import { __testing } from "../../src/ts/config/testing";
import { getDefaultConfig } from "../../src/ts/constants/default-config";
import { buildClient } from "../../src/ts/standalone/ape/adapters/ts-rest-adapter";
import { updateTitle } from "../../src/ts/utils/misc";

vi.mock("../../src/ts/constants/site", () => ({
  isStandalone: true,
  siteName: "fingertype",
}));
// no indexedDB in the test environment
vi.mock("../../src/ts/utils/file-storage", () => ({ default: {} }));

describe("the standalone site", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("starts with the hands on and without ads", () => {
    expect(getDefaultConfig()).toMatchObject({
      keymapFingers: true,
      keymapMode: "next",
      ads: "off",
    });
  });

  it("shows no ad slot, whatever the config says", () => {
    __testing.replaceConfig({ ads: "sellout" });
    const { container } = render(() => (
      <Advertisement id="ad-footer" visible="sellout" />
    ));

    expect(container.innerHTML).toBe("");
  });

  it("offers no command that needs a server", async () => {
    const offered = [];
    for (const command of commands.list) {
      if ((await command.available?.()) ?? true) offered.push(command.id);
    }

    expect(offered).toContain("viewSettings");
    expect(offered).toContain("changeKeymapFingers");
    for (const id of [
      "changeAds",
      "joinDiscord",
      "viewLeaderboards",
      "viewAccount",
      "searchProfile",
      "signOut",
    ]) {
      expect(offered).not.toContain(id);
    }
  });

  it("has its own name in the title", () => {
    updateTitle();
    expect(document.title).toMatch(/fingertype/);
    expect(document.title).not.toMatch(/monkeytype/i);
  });

  it("answers requests to the server without the network", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const response = await buildClient(contract, "").psas.get();

    expect(response.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });
});
