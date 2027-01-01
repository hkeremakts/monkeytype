import { JSXElement } from "solid-js";

import { Button } from "../../../../components/common/Button";
import { isLoadingShown } from "../../../../components/core/PageSwitcher";
import { Keytips } from "../../../../components/layout/footer/Keytips";
import { ThemeIndicator } from "../../../../components/layout/footer/ThemeIndicator";
import { sourceUrl } from "../../../../constants/site";
import { getIsScreenshotting } from "../../../../states/core";
import { isFocusMode } from "../../../../states/test";
import { cn } from "../../../../utils/cn";

export function Footer(): JSXElement {
  return (
    <footer
      class={cn("relative text-xs text-sub", {
        "opacity-0": getIsScreenshotting(),
      })}
      data-focused={isFocusMode() ? "" : undefined}
      inert={isLoadingShown()}
    >
      <Keytips />

      <div
        class={cn("-m-2 flex justify-between gap-8 transition-opacity", {
          "opacity-0": isFocusMode(),
        })}
      >
        <div class="flex flex-wrap">
          <Button
            variant="text"
            text="based on monkeytype"
            fa={{ icon: "fa-heart", fixedWidth: true }}
            href="https://monkeytype.com"
          />
          <Button
            variant="text"
            text="source code"
            fa={{ icon: "fa-code", fixedWidth: true }}
            href={sourceUrl}
          />
          <Button
            variant="text"
            text="license"
            fa={{ icon: "fa-file-contract", fixedWidth: true }}
            href="https://www.gnu.org/licenses/gpl-3.0.html"
          />
        </div>
        <ThemeIndicator />
      </div>
    </footer>
  );
}
