// Measures where the selected item is inside a container, so one highlight
// element can slide to it (a "sliding pill") instead of jumping.
//
// Mark each item with data-indicator-item; give the container `position: relative`.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function useSlidingIndicator<T extends HTMLElement>(activeIndex: number | null) {
  const containerRef = useRef<T>(null);
  const [box, setBox] = useState<Box | null>(null);
  // No slide on the very first placement, only for later moves.
  const [canAnimate, setCanAnimate] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => {
      const items = container.querySelectorAll<HTMLElement>("[data-indicator-item]");
      const item = activeIndex === null ? undefined : items[activeIndex];
      setBox(item ? { left: item.offsetLeft, top: item.offsetTop, width: item.offsetWidth, height: item.offsetHeight } : null);
    };
    measure();
    // Measure again if the layout changes (window resized, web font loaded, row wraps).
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [activeIndex]);

  useEffect(() => {
    if (box === null || canAnimate) return;
    const frame = requestAnimationFrame(() => setCanAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, [box, canAnimate]);

  const indicatorStyle = box ?? { display: "none" };
  const indicatorClass = canAnimate ? "transition-all duration-200 ease-out" : "";
  return { containerRef, indicatorStyle, indicatorClass };
}
