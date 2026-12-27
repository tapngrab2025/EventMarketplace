import { useCallback, useEffect, useRef, useState } from "react";

type Chip = { value: string; label: string };

type ChipScrollerProps = {
  chips: Chip[];
  value: string;
  onChange: (value: string) => void;
  label: string;
};

/**
 * Row of filter chips that scrolls sideways; an arrow appears only on the side that has more
 * chips (tabgrabnow/script.js initChipScrollers).
 */
export function ChipScroller({ chips, value, onChange, label }: ChipScrollerProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const update = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const max = list.scrollWidth - list.clientWidth;
    const start = list.scrollLeft <= 2;
    const end = list.scrollLeft >= max - 2;
    // Keep keyboard focus when the arrow in use reaches its end and hides.
    const focused = document.activeElement;
    if (focused === prevRef.current && start && !end) nextRef.current?.focus({ preventScroll: true });
    if (focused === nextRef.current && end && !start) prevRef.current?.focus({ preventScroll: true });
    setAtStart(start);
    setAtEnd(end);
  }, []);

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    document.fonts?.ready.then(update);
    return () => window.removeEventListener("resize", update);
  }, [update, chips.length]);

  const move = (dir: number) => {
    const list = listRef.current;
    if (!list) return;
    list.scrollBy({
      left: dir * list.clientWidth * 0.6,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  return (
    <div className={`chip-scroller${atStart ? "" : " chip-scroller--before"}${atEnd ? "" : " chip-scroller--after"}`}>
      <button
        ref={prevRef}
        className="chip-scroller__arrow chip-scroller__arrow--prev"
        type="button"
        aria-label="Show previous categories"
        hidden={atStart}
        onClick={() => move(-1)}
      >
        <i className="fa-solid fa-chevron-left" aria-hidden="true" />
      </button>
      <ul className="events__filters chip-scroller__list" aria-label={label} ref={listRef} onScroll={update}>
        {chips.map((chip) => (
          <li key={chip.value}>
            <button
              className={`chip${value === chip.value ? " chip--active" : ""}`}
              type="button"
              aria-pressed={value === chip.value}
              onClick={() => onChange(chip.value)}
            >
              {chip.label}
            </button>
          </li>
        ))}
      </ul>
      <button
        ref={nextRef}
        className="chip-scroller__arrow chip-scroller__arrow--next"
        type="button"
        aria-label="Show more categories"
        hidden={atEnd}
        onClick={() => move(1)}
      >
        <i className="fa-solid fa-chevron-right" aria-hidden="true" />
      </button>
    </div>
  );
}
