// states/test loads the keymap layout on import: read it from disk
import "../__harness__/mock-static";
import { cleanup, render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getAuthState,
  getUserId,
  isAuthAvailable,
} from "../../src/ts/auth/state";
import { commands } from "../../src/ts/commandline/lists";
import { getConfigSnapshot } from "../../src/ts/config/store";
import { __testing } from "../../src/ts/config/testing";
import { getDefaultUserData } from "../../src/ts/constants/user-data";
import { toHistoryFile } from "../../src/ts/local-history/file";
import { HistoryStore } from "../../src/ts/local-history/store";
import { boot } from "../../src/ts/standalone/boot";
import { UserDetails } from "../../src/ts/standalone/components/pages/profile/UserDetails";
import * as RemoteConfig from "../../src/ts/standalone/config/remote";
import * as Notifications from "../../src/ts/states/notifications";
import * as Misc from "../../src/ts/utils/misc";
import { setTestUserId } from "../__harness__/auth-user";
import { localResult, memoryStore } from "../__harness__/local-history";

vi.mock("../../src/ts/constants/site", () => ({
  isStandalone: true,
  siteName: "fingertype",
}));
// no indexedDB in the test environment
vi.mock("../../src/ts/utils/file-storage", () => ({ default: {} }));
const { getHistoryStore } = vi.hoisted(() => ({ getHistoryStore: vi.fn() }));
vi.mock("../../src/ts/local-history/browser-store", () => ({
  getHistoryStore,
}));
// the app's own, without the swaps of the standalone build
vi.mock("../../src/ts/session-data", () => ({ reloadUserData: vi.fn() }));
vi.mock("../../src/ts/ape/server-configuration", () => ({
  sync: vi.fn(),
  get: vi.fn(),
  configurationPromise: Promise.resolve(true),
}));

/** A file to choose (jsdom's can't be read). */
function fileOf(content: string): File {
  const file = new File([content], "history.json");
  file.text = async () => content;
  return file;
}

describe("the history of the standalone site", () => {
  let store: HistoryStore;

  beforeEach(() => {
    store = memoryStore();
    getHistoryStore.mockImplementation(async () => store);
  });
  afterEach(() => {
    cleanup();
    setTestUserId(null);
    vi.restoreAllMocks();
  });

  it("is on from the start", async () => {
    await boot();

    expect(getAuthState()).toBe("signedIn");
    expect(getUserId()).not.toBeNull();
    expect(isAuthAvailable()).toBe(true);
  });

  it("is off when the browser can't keep it, and the site still works", async () => {
    getHistoryStore.mockRejectedValue(new Error("no storage"));
    const notify = vi
      .spyOn(Notifications, "showNoticeNotification")
      .mockReturnValue(0);
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await boot();

    expect(getAuthState()).toBe("signedOut");
    expect(getUserId()).toBeNull();
    expect(notify).toHaveBeenCalledOnce();
  });

  it("leaves the settings as they are", async () => {
    __testing.replaceConfig({ keymapSize: 1.7, language: "turkish" });
    const before = getConfigSnapshot();

    await RemoteConfig.applyFromServer(await RemoteConfig.fetchFromServer());

    expect(getConfigSnapshot()).toEqual(before);
  });

  it("can be opened, but not signed out of", async () => {
    setTestUserId("local");
    const offered = [];
    for (const command of commands.list) {
      if ((await command.available?.()) ?? true) offered.push(command.id);
    }

    expect(offered).toContain("viewAccount");
    expect(offered).not.toContain("signOut");
  });

  describe("details", () => {
    const profile = {
      ...getDefaultUserData(),
      streak: 3,
      maxStreak: 12,
      typingStats: { startedTests: 50, completedTests: 40, timeTyping: 3600 },
    };
    const show = (): void => {
      render(() => <UserDetails profile={profile} isAccountPage />);
    };

    it("show the tests and the streak", () => {
      show();
      for (const text of ["50", "40", "01:00:00", "3 days", "12 days"]) {
        expect(screen.getByText(text)).toBeInTheDocument();
      }
    });

    it("save the history to a file", async () => {
      await store.putResults([localResult()], []);
      const download = vi
        .spyOn(Misc, "download")
        .mockImplementation(() => undefined);
      show();

      await userEvent.click(screen.getByText("save to a file"));

      await waitFor(() => expect(download).toHaveBeenCalledOnce());
      const { filename, data } = download.mock.calls[0]?.[0] ?? {};
      expect(filename).toMatch(/^fingertype-history-\d{4}-\d\d-\d\d\.json$/);
      expect(data?.size).toBe((await toHistoryFile(store)).length);
    });

    it("load a file", async () => {
      const other = memoryStore();
      await other.putResults([localResult(), localResult()], []);
      const notify = vi
        .spyOn(Notifications, "showSuccessNotification")
        .mockReturnValue(0);
      show();

      await userEvent.upload(
        screen.getByLabelText("history file"),
        fileOf(await toHistoryFile(other)),
      );

      await waitFor(() => expect(notify).toHaveBeenCalledOnce());
      expect(notify.mock.calls[0]?.[0]).toContain("2 tests");
      expect(await store.getResults()).toHaveLength(2);
    });

    it("say when a file can't be loaded", async () => {
      const notify = vi
        .spyOn(Notifications, "showErrorNotification")
        .mockReturnValue(0);
      show();

      await userEvent.upload(
        screen.getByLabelText("history file"),
        fileOf("hello"),
      );

      await waitFor(() => expect(notify).toHaveBeenCalledOnce());
      expect(notify.mock.calls[0]?.[1]).toMatchObject({
        error: expect.objectContaining({
          message: "This isn't a history file",
        }),
      });
    });
  });
});
