// Small animation helpers. They use the browser's Web Animations API
// (element.animate), so no animation library is needed, and every one of them
// does nothing for people whose system asks for reduced motion.

import { useEffect, useState } from "react";

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A quick "pop": grows a little and settles back. */
export function pop(element: HTMLElement | null, delayMs = 0) {
  if (!element || prefersReducedMotion()) return;
  element.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], {
    duration: 300,
    delay: delayMs,
    easing: "ease-out",
  });
}

/** A short green glow, e.g. when a prerequisite becomes done. */
export function flashGreen(element: HTMLElement | null) {
  if (!element || prefersReducedMotion()) return;
  element.animate(
    [
      { transform: "scale(1)", boxShadow: "0 0 0 0 rgb(16 185 129 / 0.5)" },
      { transform: "scale(1.06)", boxShadow: "0 0 0 6px rgb(16 185 129 / 0)" },
      { transform: "scale(1)", boxShadow: "0 0 0 0 rgb(16 185 129 / 0)" },
    ],
    { duration: 500, easing: "ease-out" },
  );
}

/** Folds an element's height to zero while fading it out; resolves when done. */
export async function collapse(element: HTMLElement | null): Promise<void> {
  if (!element || prefersReducedMotion()) return;
  element.style.overflow = "hidden";
  const height = element.offsetHeight;
  await element.animate(
    [
      { height: `${height}px`, opacity: 1 },
      { height: "0px", opacity: 0, paddingTop: "0px", paddingBottom: "0px" },
    ],
    { duration: 250, easing: "ease-in", fill: "forwards" },
  ).finished;
}

/**
 * Keeps something on screen for `exitMs` after `visible` turns false, so it can
 * fade out instead of disappearing. `leaving` is true during that time.
 */
export function usePresence(visible: boolean, exitMs = 250) {
  const [rendered, setRendered] = useState(visible);
  useEffect(() => {
    if (visible) {
      setRendered(true);
      return;
    }
    const timer = setTimeout(() => setRendered(false), prefersReducedMotion() ? 0 : exitMs);
    return () => clearTimeout(timer);
  }, [visible, exitMs]);
  return { rendered: visible || rendered, leaving: !visible && rendered };
}
