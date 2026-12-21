// The content size of an element, followed through resizes (the chart is centered in the canvas's
// width, and makes room above it for the height of what floats over it).
import { useLayoutEffect, useState, type RefObject } from "react";
import { flushSync } from "react-dom";

/**
 * The content size of `ref`'s element, from before the browser first paints it. The observer is
 * set before that paint, and the browser reports each size, the first one included, before it
 * paints; the size applies at once, so what it places is drawn in place from its first frame,
 * never at the size 0 and then moved.
 */
export function useElementSize(ref: RefObject<HTMLElement | null>): {
  width: number;
  height: number;
} {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      flushSync(() => setSize({ width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
