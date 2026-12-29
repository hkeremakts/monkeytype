import { describe, expect, it, vi } from "vitest";

import { commands } from "../../src/ts/commandline/lists";

// no indexedDB in the test environment
vi.mock("../../src/ts/utils/file-storage", () => ({ default: {} }));

describe("command line: keymap fingers", () => {
  it("lists keymap fingers right after keymap keys", () => {
    const ids = commands.list.map((command) => command.id);

    expect(ids).toContain("changeKeymapKeys");
    expect(ids[ids.indexOf("changeKeymapKeys") + 1]).toBe(
      "changeKeymapFingers",
    );
  });
});
