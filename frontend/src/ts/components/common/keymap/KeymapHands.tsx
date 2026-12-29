import { animate, type JSAnimation } from "animejs";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Index,
  JSX,
  JSXElement,
  onCleanup,
  Show,
  untrack,
} from "solid-js";

import { cn } from "../../../utils/cn";
import { applyReducedMotion } from "../../../utils/misc";
import {
  blendPoses,
  FingerShape,
  getHandShapes,
  getPose,
  HandsGeometry,
  PlacedKey,
  Press,
  Shape,
} from "./handsGeometry";

/** how long the hands take from one key to the next, in ms */
const GLIDE_DURATION = 90;
/** how much wider and narrower than the shapes the outline is cut */
const OUTLINE = 0.07;
/** how much smaller than its key the hole in a pressing finger is */
const HOLE_INSET = 0.125;
/** points up, its tip 1.1 above the centre */
const SHIFT_ARROW = "M0 -1.1L1.1 0H.5V.9H-.5V0H-1.1Z";

// Spread because Solid takes the SVG attribute names, not React's camel case
const fadeStart: JSX.StopSVGAttributes<SVGStopElement> = {
  "stop-color": "white",
};
const fadeEnd: JSX.StopSVGAttributes<SVGStopElement> = {
  "stop-color": "black",
};

/**
 * Two hands over the keymap, drawn purely from their geometry and the pressing
 * fingers. Colours come from the theme; white and black only shape the masks.
 * The hands glide to new presses and jump to a new geometry.
 */
export function KeymapHands(props: {
  geometry: HandsGeometry;
  presses: readonly Press[];
}): JSXElement {
  const id = createUniqueId();
  const gradientId = `${id}-gradient`;
  const fadeId = `${id}-fade`;
  const outlineId = `${id}-outline`;

  // where the hands are heading, and what is drawn right now
  let geometry = untrack(() => props.geometry);
  let target = untrack(() => getPose(props.geometry, props.presses));
  const [pose, setPose] = createSignal(target);
  let glide: JSAnimation | undefined;

  createEffect(() => {
    const nextGeometry = props.geometry;
    const nextTarget = getPose(nextGeometry, props.presses);
    const isNewGeometry = nextGeometry !== geometry;
    // by value: the presses are a new array each time
    if (
      !isNewGeometry &&
      JSON.stringify(nextTarget) === JSON.stringify(target)
    ) {
      return;
    }
    geometry = nextGeometry;
    target = nextTarget;
    glide?.pause();

    if (isNewGeometry || applyReducedMotion(GLIDE_DURATION) === 0) {
      setPose(nextTarget);
      return;
    }

    const from = untrack(pose);
    const state = { progress: 0 };
    glide = animate(state, {
      progress: 1,
      duration: GLIDE_DURATION,
      ease: "out(2)",
      onUpdate: () => setPose(blendPoses(from, nextTarget, state.progress)),
      onComplete: () => setPose(nextTarget),
    });
  });

  onCleanup(() => glide?.pause());

  const handShapes = createMemo(() => getHandShapes(props.geometry, pose()));

  const shapes = createMemo((): Shape[] => {
    const { left, right } = handShapes();
    return [left, right].flatMap((hand) => [
      hand.palm,
      ...Object.values(hand.fingers),
    ]);
  });

  const area = (): HandsGeometry["area"] => props.geometry.area;

  return (
    <svg
      data-ui-element="keymapHands"
      aria-hidden="true"
      class="pointer-events-none absolute"
      viewBox={`${area().x} ${area().y} ${area().width} ${area().height}`}
      style={{
        // 1 key unit is 2rem
        left: `${area().x * 2}rem`,
        top: `${area().y * 2}rem`,
        width: `${area().width * 2}rem`,
        height: `${area().height * 2}rem`,
      }}
    >
      <defs>
        <linearGradient
          id={gradientId}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2="0"
          y1={props.geometry.fade.from}
          y2={props.geometry.fade.to}
        >
          <stop offset="0" {...fadeStart}></stop>
          <stop offset="1" {...fadeEnd}></stop>
        </linearGradient>
        <mask id={fadeId} maskUnits="userSpaceOnUse" {...area()}>
          <rect {...area()} fill={`url(#${gradientId})`}></rect>
        </mask>
        <mask id={outlineId} maskUnits="userSpaceOnUse" {...area()}>
          <Index each={shapes()}>
            {(shape) => (
              <ShapePath shape={shape()} color="white" grow={OUTLINE} />
            )}
          </Index>
          <Index each={shapes()}>
            {(shape) => (
              <ShapePath shape={shape()} color="black" grow={-OUTLINE} />
            )}
          </Index>
        </mask>
      </defs>
      <g mask={`url(#${fadeId})`}>
        {/* opacity on the group, so overlaps do not add up */}
        <g opacity="0.1">
          <Index each={shapes()}>
            {(shape) => <ShapePath shape={shape()} color="sub" />}
          </Index>
        </g>
        <rect
          {...area()}
          class="fill-sub"
          opacity="0.75"
          mask={`url(#${outlineId})`}
        ></rect>
        <For each={props.presses}>
          {(press) => (
            <PressingFinger
              press={press}
              shape={handShapes()[press.hand].fingers[press.finger]}
              area={area()}
            />
          )}
        </For>
      </g>
    </svg>
  );
}

/** a finger on its way to a key, in the main colour, with its key cut out */
function PressingFinger(props: {
  press: Press;
  shape: FingerShape;
  area: HandsGeometry["area"];
}): JSXElement {
  const id = createUniqueId();
  const gradientId = `${id}-gradient`;
  const strokeMaskId = `${id}-stroke`;
  const outlineMaskId = `${id}-outline`;

  const stop = (opacity: number): JSX.StopSVGAttributes<SVGStopElement> => ({
    "stop-color": "currentColor",
    "stop-opacity": opacity,
  });

  return (
    <g
      data-ui-element="pressingFinger"
      data-finger={`${props.press.hand} ${props.press.finger}`}
    >
      <defs>
        {/* currentColor resolves here, not where the gradient is used */}
        <linearGradient
          id={gradientId}
          class="text-main"
          gradientUnits="userSpaceOnUse"
          x1={props.shape.tip.x}
          y1={props.shape.tip.y}
          x2={props.shape.knuckle.x}
          y2={props.shape.knuckle.y}
        >
          <stop offset="0.35" {...stop(1)}></stop>
          <stop offset="1" {...stop(0)}></stop>
        </linearGradient>
        <mask id={strokeMaskId} maskUnits="userSpaceOnUse" {...props.area}>
          <rect {...props.area} fill="white"></rect>
          <KeyHole pressed={props.press.key} />
        </mask>
        <mask id={outlineMaskId} maskUnits="userSpaceOnUse" {...props.area}>
          <ShapePath shape={props.shape} color="white" grow={OUTLINE} />
          <ShapePath shape={props.shape} color="black" grow={-OUTLINE} />
          <KeyHole pressed={props.press.key} />
        </mask>
      </defs>
      <g opacity="0.4" mask={`url(#${strokeMaskId})`}>
        <path
          d={props.shape.path}
          stroke={`url(#${gradientId})`}
          fill="none"
          {...{
            "stroke-width": props.shape.width,
            "stroke-linecap": "round",
          }}
        ></path>
      </g>
      <rect
        {...props.area}
        fill={`url(#${gradientId})`}
        mask={`url(#${outlineMaskId})`}
      ></rect>
      <Show when={props.press.key === undefined}>
        <path
          data-ui-element="shiftArrow"
          d={SHIFT_ARROW}
          transform={`translate(${props.shape.tip.x} ${props.shape.tip.y}) scale(0.2)`}
          class="fill-main stroke-main"
          {...{ "stroke-width": "0.25", "stroke-linejoin": "round" }}
        ></path>
      </Show>
    </g>
  );
}

/** cuts the pressed key out of a mask, so its legend stays readable */
function KeyHole(props: { pressed: PlacedKey | undefined }): JSXElement {
  return (
    <Show when={props.pressed}>
      {(key) => (
        <rect
          x={key().x - (key().width - HOLE_INSET) / 2}
          y={key().y - (key().height - HOLE_INSET) / 2}
          width={key().width - HOLE_INSET}
          height={key().height - HOLE_INSET}
          rx="0.15"
          transform={`rotate(${key().rotation} ${key().x} ${key().y})`}
          fill="black"
        ></rect>
      )}
    </Show>
  );
}

function ShapePath(props: {
  shape: Shape;
  /** the theme's sub colour, or white and black inside masks */
  color: "sub" | "white" | "black";
  /** added to the stroke width */
  grow?: number;
}): JSXElement {
  const fill = (): string | undefined => {
    if (!props.shape.isFilled) return "none";
    return props.color === "sub" ? undefined : props.color;
  };

  const strokeShape = (): JSX.PathSVGAttributes<SVGPathElement> => ({
    "stroke-width": props.shape.width + (props.grow ?? 0),
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });

  return (
    <path
      d={props.shape.path}
      class={cn(
        props.color === "sub" && "stroke-sub",
        props.color === "sub" && props.shape.isFilled && "fill-sub",
      )}
      stroke={props.color === "sub" ? undefined : props.color}
      fill={fill()}
      {...strokeShape()}
    ></path>
  );
}
