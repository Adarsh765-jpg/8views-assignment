import { useEffect } from "react";

/** Sets the browser tab title, e.g. "Dashboard · Tracker". */
export function usePageTitle(title: string | null) {
  useEffect(() => {
    document.title = title ? `${title} · Tracker` : "Tracker";
  }, [title]);
}
