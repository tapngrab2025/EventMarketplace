import { Children, useCallback, useEffect, useState, type ReactNode } from "react";
import useEmblaCarousel from "embla-carousel-react";

/** Items per view and spacing from a min-width breakpoint up, like Owl's `responsive` option. */
export type CarouselBreakpoint = { items: number; margin?: number; stagePadding?: number };

type CarouselProps = {
  children: ReactNode;
  /** Keyed by min-width in px; 0 is required. */
  responsive: Record<number, CarouselBreakpoint>;
  /** Used for the dots' and arrows' accessible names, e.g. "products". */
  label: string;
  nav?: boolean;
  className?: string;
};

function useBreakpoint(responsive: Record<number, CarouselBreakpoint>) {
  const pick = () => {
    const width = typeof window === "undefined" ? 0 : window.innerWidth;
    const key = Object.keys(responsive)
      .map(Number)
      .sort((a, b) => a - b)
      .filter((min) => width >= min)
      .pop() ?? 0;
    return { margin: 24, stagePadding: 0, ...responsive[0], ...responsive[key] };
  };
  const [current, setCurrent] = useState(pick);
  useEffect(() => {
    const onResize = () => setCurrent(pick());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // responsive is a literal from the caller; reading it once is intended
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return current;
}

/**
 * Slider built on Embla that renders Owl Carousel's class names (owl-stage-outer, owl-item,
 * owl-dots…), so the design's existing carousel styles apply unchanged.
 */
export function Carousel({ children, responsive, label, nav = false, className = "" }: CarouselProps) {
  const slides = Children.toArray(children);
  const { items, margin, stagePadding } = useBreakpoint(responsive);
  const fits = slides.length <= items;
  const [viewportRef, embla] = useEmblaCarousel({
    align: "start",
    containScroll: "trimSnaps",
    active: !fits,
  });
  const [snaps, setSnaps] = useState<number[]>([]);
  const [selected, setSelected] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const sync = useCallback(() => {
    if (!embla) return;
    setSnaps(embla.scrollSnapList());
    setSelected(embla.selectedScrollSnap());
    setCanPrev(embla.canScrollPrev());
    setCanNext(embla.canScrollNext());
  }, [embla]);

  useEffect(() => {
    if (!embla) return;
    sync();
    embla.on("select", sync).on("reInit", sync);
    return () => {
      embla.off("select", sync).off("reInit", sync);
    };
  }, [embla, sync]);

  // Slide widths change with the breakpoint; let Embla re-measure.
  useEffect(() => {
    embla?.reInit({ active: !fits });
  }, [embla, items, margin, stagePadding, fits]);

  const width = `calc((100% - ${2 * stagePadding}px - ${(items - 1) * margin}px) / ${items})`;
  const showControls = !fits && snaps.length > 1;

  return (
    <div className={`owl-carousel owl-theme owl-loaded ${className}`} aria-roledescription="carousel" aria-label={label}>
      <div className="owl-stage-outer" ref={viewportRef}>
        <div className="owl-stage" style={{ paddingLeft: stagePadding, paddingRight: stagePadding }}>
          {slides.map((slide, i) => (
            <div
              className="owl-item"
              key={i}
              style={{ width, marginRight: i === slides.length - 1 ? 0 : margin }}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slides.length}`}
            >
              {slide}
            </div>
          ))}
        </div>
      </div>
      {nav && (
        <div className={`owl-nav${showControls ? "" : " disabled"}`}>
          <button
            type="button"
            className={`owl-prev${canPrev ? "" : " disabled"}`}
            aria-label={`Previous ${label}`}
            disabled={!canPrev}
            onClick={() => embla?.scrollPrev()}
          >
            <i className="fa-solid fa-chevron-left" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`owl-next${canNext ? "" : " disabled"}`}
            aria-label={`Next ${label}`}
            disabled={!canNext}
            onClick={() => embla?.scrollNext()}
          >
            <i className="fa-solid fa-chevron-right" aria-hidden="true" />
          </button>
        </div>
      )}
      {!nav && <div className="owl-nav disabled" />}
      <div className={`owl-dots${showControls ? "" : " disabled"}`} hidden={!showControls}>
        {snaps.map((_, i) => (
          <button
            key={i}
            type="button"
            className={`owl-dot${i === selected ? " active" : ""}`}
            aria-label={`Show ${label}, position ${i + 1}`}
            aria-current={i === selected || undefined}
            onClick={() => embla?.scrollTo(i)}
          >
            <span />
          </button>
        ))}
      </div>
    </div>
  );
}
