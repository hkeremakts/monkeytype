import { Link } from "@tanstack/solid-router";
import { JSXElement } from "solid-js";

import { siteName } from "../../../../constants/site";
import { getRoutePage } from "../../../../states/router";
import { isFocusMode } from "../../../../states/test";
import { restartTest } from "../../../../test/test-logic";
import { cn } from "../../../../utils/cn";

/** An F key: its bump is where the left index finger rests. */
export function Logo(): JSXElement {
  return (
    <Link
      to="/"
      class="group/logo -m-2 flex h-6 w-max gap-2 rounded-[0.8rem] p-2"
      aria-label={`${siteName} home`}
      style={{
        "box-sizing": "content-box",
        "font-family": "Lexend Deca ,sans-serif",
      }}
      data-ui-element="logo"
      onClick={() => {
        if (getRoutePage() === "test") void restartTest();
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        class={cn(
          "h-full fill-none stroke-[currentColor] text-main transition-colors",
          { "text-sub": isFocusMode() },
        )}
        style={{
          "stroke-width": "6",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }}
      >
        <rect x="4" y="4" width="56" height="56" rx="14"></rect>
        <path d="M40 14h-2q-7 0-7 7v17M23 25h14M27 49h10"></path>
      </svg>
      <div class="hidden h-6 place-content-center text-[2rem] leading-0 sm:grid">
        <h1
          class={cn("-mt-[0.11em] text-text transition-colors duration-250", {
            "text-sub": isFocusMode(),
          })}
          data-ui-element="logoText"
        >
          {siteName}
        </h1>
      </div>
    </Link>
  );
}
