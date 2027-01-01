import { JSXElement } from "solid-js";

import { Button } from "../../../components/common/Button";
import { H2, H3 } from "../../../components/common/Headers";
import { CommandlineHotkey } from "../../../components/core/hotkeys/CommandlineHotkey";
import { QuickRestartHotkey } from "../../../components/core/hotkeys/QuickRestartHotkey";
import { siteName, sourceUrl } from "../../../constants/site";

export function AboutPage(): JSXElement {
  return (
    <div class="content-grid grid gap-8">
      <section>
        <H2 fa={{ icon: "fa-info-circle" }} text="about" />
        <p>
          {siteName} is a typing test with two hands over the keyboard on the
          screen: they show which finger presses the next key. It is a modified
          copy of Monkeytype and is not connected to it. There is no server
          behind it: your settings and your tests stay in this browser.
        </p>
      </section>
      <section>
        <H3 fa={{ icon: "fa-chart-line" }} text="history" />
        <p>
          Every finished test is added to your history, which shows your
          personal bests, averages and progress. Each browser has its own
          history, and clearing the browser&apos;s data deletes it. You can save
          it to a file there, and load that file in another browser. Tests from
          Monkeytype can be added too: load the results.csv that its account
          page exports.
        </p>
      </section>
      <section>
        <H3 fa={{ icon: "fa-hand-paper" }} text="finger guide" />
        <p>
          The hands are the setting &quot;keymap fingers&quot;. If the keys on
          the screen don&apos;t match your keyboard, change &quot;keymap
          layout&quot;, for example to &quot;turkish q iso&quot;.
        </p>
      </section>
      <section>
        <H3 fa={{ icon: "fa-keyboard" }} text="keybinds" />
        <p>
          You can use <QuickRestartHotkey /> to restart the typing test. Open
          the command line by pressing <CommandlineHotkey /> - there you can
          access all the functionality you need without touching your mouse.
        </p>
      </section>
      <section>
        <H3 fa={{ icon: "fa-list-ol" }} text="stats" />
        <dl class="grid">
          <dt class="col-1 mr-4">wpm</dt>
          <dd class="col-2">
            - total number of characters in the correctly typed words (including
            spaces), divided by 5 and normalised to 60 seconds.
          </dd>

          <dt class="col-1 mr-4">raw wpm</dt>
          <dd class="col-2">
            - calculated just like wpm, but also includes incorrect words.
          </dd>

          <dt class="col-1 mr-4">acc</dt>
          <dd class="col-2">- percentage of correctly pressed keys.</dd>

          <dt class="col-1 mr-4">consistency</dt>
          <dd class="col-2">
            - based on the variance of your raw wpm. Closer to 100% is better.
          </dd>
        </dl>
      </section>
      <section>
        <H2 fa={{ icon: "fa-heart" }} text="credits" />
        <p>
          Almost everything here was made by Miodec and the contributors of
          Monkeytype. The finger guide and the Turkish Q ISO layout were added
          in this copy, in December 2026, with the help of AI. Like the
          original, it is free software under the GNU General Public License,
          version 3, without any warranty.
        </p>
        <div class="mt-4 grid w-full grid-cols-1 gap-4 text-xl sm:grid-cols-3">
          <Button
            text="monkeytype"
            fa={{ icon: "fa-keyboard" }}
            href="https://monkeytype.com"
            class="w-full p-8"
          />
          <Button
            text="source code"
            fa={{ icon: "fa-code" }}
            href={sourceUrl}
            class="w-full p-8"
          />
          <Button
            text="license"
            fa={{ icon: "fa-file-contract" }}
            href="https://www.gnu.org/licenses/gpl-3.0.html"
            class="w-full p-8"
          />
        </div>
      </section>
    </div>
  );
}
