import { useLayoutEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, SplitText);

/**
 * The design's motion for inner pages: [data-split] headings slide up line by line and
 * [data-reveal] blocks fade up as they scroll into view. Only with
 * prefers-reduced-motion: no-preference; reverted on unmount. Cards that filters show and
 * hide are deliberately left alone so a filter never leaves one invisible.
 */
export function usePageMotion(root: RefObject<HTMLElement>, ready = true) {
  useLayoutEffect(() => {
    const scope = root.current;
    if (!ready || !scope) return;
    const $$ = (sel: string) => gsap.utils.toArray<HTMLElement>(sel, scope);

    const mm = gsap.matchMedia(scope);
    mm.add(
      { motionOK: "(prefers-reduced-motion: no-preference)", isDesktop: "(min-width: 992px)" },
      (context) => {
        const { motionOK, isDesktop } = context.conditions as { motionOK: boolean; isDesktop: boolean };
        if (!motionOK) return;

        $$("[data-split]").forEach((heading) => {
          SplitText.create(heading, {
            type: "lines",
            mask: "lines",
            autoSplit: true,
            onSplit: (self) =>
              gsap.from(self.lines, {
                yPercent: 105,
                duration: 0.9,
                stagger: 0.1,
                ease: "power4.out",
                scrollTrigger: { trigger: heading, start: "top 88%", once: true },
              }),
          });
        });

        const reveals = $$("[data-reveal]");
        if (reveals.length) {
          gsap.set(reveals, { autoAlpha: 0, y: isDesktop ? 40 : 24 });
          ScrollTrigger.batch(reveals, {
            start: "top 88%",
            once: true,
            onEnter: (batch) =>
              gsap.to(batch, {
                autoAlpha: 1,
                y: 0,
                duration: 0.7,
                stagger: 0.1,
                ease: "power2.out",
                overwrite: true,
                clearProps: "transform,opacity,visibility",
              }),
          });
        }
      },
    );

    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh);
    return () => mm.revert();
  }, [root, ready]);
}
