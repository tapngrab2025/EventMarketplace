import { useEffect } from "react";

/**
 * Links like /terms#refunds arrive through the app's router, which doesn't scroll to the
 * hash, so scroll to it once the page has rendered.
 */
export function useHashScroll() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }, []);
}
