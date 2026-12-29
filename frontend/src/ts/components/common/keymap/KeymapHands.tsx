import { createMemo, createUniqueId, Index, JSX, JSXElement } from "solid-js";

import { cn } from "../../../utils/cn";
import { getHandShapes, getPose, HandsGeometry, Shape } from "./handsGeometry";

/** how much wider and narrower than the shapes the outline is cut */
const OUTLINE = 0.07;

// Spread because Solid takes the SVG attribute names, not React's camel case
const fadeStart: JSX.StopSVGAttributes<SVGStopElement> = {
  "stop-color": "white",
};
const fadeEnd: JSX.StopSVGAttributes<SVGStopElement> = {
  "stop-color": "black",
};

/**
 * Two hands over the keymap, drawn purely from their geometry. Colours come
 * from the theme; white and black only shape the masks.
 */
export function KeymapHands(props: { geometry: HandsGeometry }): JSXElement {
  const id = createUniqueId();
  const gradientId = `${id}-gradient`;
  const fadeId = `${id}-fade`;
  const outlineId = `${id}-outline`;

  const shapes = createMemo((): Shape[] => {
    const { left, right } = getHandShapes(
      props.geometry,
      getPose(props.geometry),
    );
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
      </g>
    </svg>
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
