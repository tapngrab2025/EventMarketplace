import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export type CoverflowSlide = { key: string | number; title: string; image: string; alt: string };

type CoverflowProps = {
  slides: CoverflowSlide[];
  active: number;
  onChange: (index: number) => void;
  fallbackImage: string;
};

/**
 * Fanned, overlapping poster carousel from the design's hero (tabgrabnow/script.js
 * initCoverflow). Side posters are clickable, arrows and swipes move it, and it wraps.
 */
export function Coverflow({ slides, active, onChange, fallbackImage }: CoverflowProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [slideWidth, setSlideWidth] = useState(340);
  const total = slides.length;

  const goTo = useCallback((index: number) => onChange((index + total) % total), [onChange, total]);

  // Card width differs per breakpoint (mediaqueries.css); the fan geometry scales with it.
  useLayoutEffect(() => {
    const measure = () => {
      const first = stageRef.current?.querySelector<HTMLElement>(".coverflow__slide");
      if (first?.offsetWidth) setSlideWidth(first.offsetWidth);
    };
    measure();
    let timer: number | undefined;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 120);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.clearTimeout(timer);
    };
  }, [total]);

  // Swipe
  const startX = useRef<number | null>(null);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const down = (e: PointerEvent) => (startX.current = e.clientX);
    const up = (e: PointerEvent) => {
      if (startX.current === null) return;
      const dx = e.clientX - startX.current;
      if (Math.abs(dx) > 40) goTo(active + (dx < 0 ? 1 : -1));
      startX.current = null;
    };
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointerup", up);
    return () => {
      stage.removeEventListener("pointerdown", down);
      stage.removeEventListener("pointerup", up);
    };
  }, [active, goTo]);

  const offsetOf = (index: number) => {
    let diff = index - active;
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
    return diff;
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(active + 1);
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(active - 1);
    }
  };

  const w = slideWidth;
  return (
    <>
      <div className="coverflow" ref={stageRef} tabIndex={0} onKeyDown={onKey}>
        {slides.map((slide, i) => {
          const off = offsetOf(i);
          const abs = Math.abs(off);
          const dir = Math.sign(off);
          // Fan geometry measured from the 1280px mockup (card width 340px).
          const x = dir * (abs === 1 ? w * 0.61 : w * 1.135);
          const y = abs === 0 ? 0 : abs === 1 ? w * 0.14 : w * 0.41;
          const rot = dir * (abs === 1 ? 9 : 20);
          const scale = abs === 0 ? 1 : abs === 1 ? 0.9 : 0.8;
          return (
            <figure
              key={slide.key}
              className={`coverflow__slide${off === 0 ? " coverflow__slide--active" : ""}`}
              style={{
                transform: `translateX(${x}px) translateY(${y}px) rotate(${rot}deg) scale(${scale})`,
                zIndex: 10 - abs,
                opacity: abs > 2 ? 0 : 1,
              }}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${total}`}
              aria-hidden={off !== 0}
              onClick={() => off !== 0 && goTo(i)}
            >
              <img
                src={slide.image}
                width={680}
                height={814}
                alt={slide.alt}
                onError={(e) => {
                  if (e.currentTarget.src !== fallbackImage) e.currentTarget.src = fallbackImage;
                }}
              />
            </figure>
          );
        })}
      </div>
      {total > 1 && (
        <div className="pill-dots event-showcase__dots" role="tablist" aria-label="Choose featured event">
          {slides.map((slide, i) => (
            <button
              key={slide.key}
              type="button"
              role="tab"
              className={`pill-dots__dot${i === active ? " pill-dots__dot--active" : ""}`}
              aria-label={`Show ${slide.title}`}
              aria-selected={i === active}
              tabIndex={i === active ? 0 : -1}
              onClick={() => goTo(i)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  const next = (active + (e.key === "ArrowRight" ? 1 : -1) + total) % total;
                  goTo(next);
                  (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                }
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
