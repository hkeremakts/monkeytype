import { createMemo, JSXElement, Show } from "solid-js";

import { getConfig } from "../../../config/store";
import { showCommandline } from "../../../states/commandline";
import { getModifierState, isCapsLockOn } from "../../../states/modifiers";
import { getPressedKeyCodes } from "../../../states/pressed-keys";
import {
  getKeymapFlashState,
  getKeymapHighlightKey,
} from "../../../states/test";
import { wordsHaveNumbers } from "../../../test/engine/state";
import { type KeyFlash, Keymap } from "../../common/keymap/Keymap";
import { getKeymapLookFromConfig } from "./keymap-look";

/** how much larger the keymap is drawn with the hands: they need the room */
const HANDS_SCALE = 1.8;

/**
 * The test page's keymap: the config's look, and per keymap mode either the
 * next key ("next"), the typed keys' flashes ("react") or the
 * held keys ("live").
 */
export function TestKeymap(): JSXElement {
  const flashes = createMemo(
    (): Record<string, KeyFlash | undefined> | undefined => {
      if (getConfig.keymapMode !== "react") return undefined;
      if (!getConfig.blindMode) return getKeymapFlashState;
      // blind mode hides mistakes: every flash shows as correct
      const shown: Record<string, KeyFlash | undefined> = {};
      for (const [legend, flash] of Object.entries(getKeymapFlashState)) {
        shown[legend] = flash && { ...flash, correct: true };
      }
      return shown;
    },
  );

  // the hands show the finger for the next key; steno has no home keys
  const showHands = createMemo(
    () =>
      getConfig.keymapFingers &&
      getConfig.keymapMode === "next" &&
      getConfig.keymapStyle !== "steno" &&
      getConfig.keymapStyle !== "steno_matrix",
  );

  // the key to press next ("next" mode)
  const nextKey = createMemo((): string | undefined => {
    if (getConfig.keymapMode !== "next") return undefined;
    // zen has no next key: with the hands, the last test's must not stay lit
    if (showHands() && getConfig.mode === "zen") return undefined;
    return getKeymapHighlightKey();
  });
  const nextKeyHighlights = createMemo((): ReadonlySet<string> | undefined => {
    const key = nextKey();
    return key === undefined ? undefined : new Set([key]);
  });

  return (
    <Show when={getConfig.keymapMode !== "off" && getKeymapLookFromConfig()}>
      {(look) => (
        <Keymap
          {...look()}
          scale={look().scale * (showHands() ? HANDS_SCALE : 1)}
          // "next" highlights digits too, so words with numbers need the row
          shownKeys={
            look().shownKeys === "minimal" &&
            wordsHaveNumbers() &&
            getConfig.keymapMode === "next"
              ? "minimal_numrow"
              : look().shownKeys
          }
          modifiers={{ ...getModifierState(), capsLock: isCapsLockOn() }}
          legendHighlights={nextKeyHighlights()}
          nextCharacter={nextKey()}
          codeHighlights={
            getConfig.keymapMode === "live" ? getPressedKeyCodes() : undefined
          }
          legendFlashes={flashes()}
          showHands={showHands()}
          onLayoutIndicatorClick={() =>
            showCommandline({ subgroupOverride: "keymapLayout" })
          }
        />
      )}
    </Show>
  );
}
