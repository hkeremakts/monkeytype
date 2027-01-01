import { UserProfile } from "@monkeytype/schemas/users";
import { createSignal, JSXElement } from "solid-js";

import { Button } from "../../../../components/common/Button";
import { siteName } from "../../../../constants/site";
import { getHistoryStore } from "../../../../local-history/browser-store";
import { readHistoryFile, toHistoryFile } from "../../../../local-history/file";
import { queryClient } from "../../../../queries";
import { baseKey } from "../../../../queries/utils/keys";
import { reloadUserData } from "../../../../session-data";
import { hideLoaderBar, showLoaderBar } from "../../../../states/loader-bar";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../../states/notifications";
import { secondsToString } from "../../../../utils/date-and-time";
import { download } from "../../../../utils/misc";
import { DeepReadonly } from "../../../../utils/types";

/** The history belongs to the browser: no name or picture, but a file of it. */
export function UserDetails(props: {
  profile: DeepReadonly<UserProfile>;
  isAccountPage?: true;
}): JSXElement {
  const stats = () => props.profile.typingStats;

  return (
    <div class="grid gap-4">
      <div class="grid grid-cols-2 gap-4 rounded bg-sub-alt p-4 sm:grid-cols-3 lg:grid-cols-5">
        <Stat name="tests started" value={stats().startedTests ?? 0} />
        <Stat name="tests completed" value={stats().completedTests ?? 0} />
        <Stat
          name="time typing"
          value={secondsToString(
            Math.round(stats().timeTyping ?? 0),
            true,
            true,
          )}
        />
        <Stat name="current streak" value={toDays(props.profile.streak)} />
        <Stat name="longest streak" value={toDays(props.profile.maxStreak)} />
      </div>
      <HistoryFile />
    </div>
  );
}

function toDays(length: number): string {
  return `${length} ${length === 1 ? "day" : "days"}`;
}

function toTests(count: number): string {
  return `${count} ${count === 1 ? "test" : "tests"}`;
}

function Stat(props: { name: string; value: string | number }): JSXElement {
  return (
    <div>
      <div class="text-sub">{props.name}</div>
      <div class="text-2xl">{props.value}</div>
    </div>
  );
}

function HistoryFile(): JSXElement {
  // Refs are assigned by SolidJS via the ref attribute
  // oxlint-disable-next-line no-unassigned-vars
  let input!: HTMLInputElement;
  const [isBusy, setBusy] = createSignal(false);

  const run = async (
    failed: string,
    action: () => Promise<void>,
  ): Promise<void> => {
    setBusy(true);
    showLoaderBar();
    try {
      await action();
    } catch (error) {
      showErrorNotification(failed, { error });
    } finally {
      hideLoaderBar();
      setBusy(false);
    }
  };

  const save = async (): Promise<void> => {
    const content = await toHistoryFile(await getHistoryStore());
    const date = new Date().toLocaleDateString("sv"); // 2027-01-31
    download({
      filename: `${siteName}-history-${date}.json`,
      data: new Blob([content], { type: "application/json" }),
    });
  };

  const load = async (file: File): Promise<void> => {
    const { added, known, unreadable } = await readHistoryFile(
      await getHistoryStore(),
      await file.text(),
    );
    await reloadUserData();
    await queryClient.refetchQueries({
      queryKey: baseKey("results", { isUserSpecific: true }),
    });
    const details = [
      known > 0 && `${known} were already here`,
      unreadable > 0 && `${unreadable} couldn't be read`,
    ].filter((it) => it !== false);
    showSuccessNotification(
      `Added ${toTests(added)}${details.length > 0 ? ` (${details.join(", ")})` : ""}`,
    );
  };

  return (
    <div class="flex flex-wrap items-center gap-2">
      <div class="grow basis-80 text-sm text-sub">
        Your tests are kept in this browser only. Clearing its data deletes
        them, so save them to a file now and then.
      </div>
      <Button
        text="save to a file"
        fa={{ icon: "fa-file-export", fixedWidth: true }}
        disabled={isBusy()}
        onClick={() => void run("Failed to save the history", save)}
      />
      <Button
        text="load a file"
        balloon={{
          text: "from this site, or monkeytype's results.csv",
          position: "up-right",
        }}
        fa={{ icon: "fa-file-import", fixedWidth: true }}
        disabled={isBusy()}
        onClick={() => input.click()}
      />
      <input
        ref={input}
        type="file"
        accept=".json,.csv,application/json,text/csv"
        aria-label="history file"
        class="hidden"
        onChange={() => {
          const file = input.files?.[0];
          if (file === undefined) return;
          void run("Failed to load the history", async () => load(file)).then(
            // the same file can be chosen again
            () => (input.value = ""),
          );
        }}
      />
    </div>
  );
}
