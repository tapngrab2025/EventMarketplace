import { useLayoutEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, SplitText);

/**
 * Home page motion, ported from the motion part of tabgrabnow/assets/js/script.js.
 * Everything is scoped to `root`, runs only with prefers-reduced-motion: no-preference,
 * and is reverted on unmount. Without it the page shows its final, static state.
 * Runs once `ready` is true, i.e. after the events and products have rendered.
 */
export function useHomeMotion(root: RefObject<HTMLElement>, ready: boolean) {
  useLayoutEffect(() => {
    const scope = root.current;
    if (!ready || !scope) return;

    const $$ = (sel: string) => gsap.utils.toArray<HTMLElement>(sel, scope);
    const $ = (sel: string) => scope.querySelector<HTMLElement>(sel);
    const restoreTransitions = (targets: Element[]) =>
      gsap.delayedCall(0.1, () => gsap.set(targets, { clearProps: "transition" }));

    const mm = gsap.matchMedia(scope);
    mm.add(
      { motionOK: "(prefers-reduced-motion: no-preference)", isDesktop: "(min-width: 992px)" },
      (context) => {
        const { motionOK, isDesktop } = context.conditions as { motionOK: boolean; isDesktop: boolean };
        if (!motionOK) return;

        gsap.defaults({ ease: "power2.out", duration: 0.8 });

        // 1. Hero headline words rise through a mask, then the lead and search fade up.
        const title = $(".hero__title");
        if (title) {
          const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
          const split = SplitText.create(title, { type: "words", mask: "words", wordsClass: "hero__word" });
          tl.from(split.words, { yPercent: 110, duration: 0.9, stagger: 0.07 }, 0.1);
          tl.from($$("[data-hero-fade]"), { y: isDesktop ? 24 : 14, autoAlpha: 0, duration: 0.7, stagger: 0.1 }, "-=0.5");
        }

        // 2. Hero shapes slide in from their side, then drift with scroll.
        $$("[data-parallax]").forEach((shape, i) => {
          const speed = Number(shape.dataset.parallax) || 40;
          const dir = speed < 0 ? -1 : 1;
          const base = Number(shape.dataset.rotate) || 0;
          gsap.set(shape, { rotation: base });
          gsap.from(shape, { x: dir * 80, autoAlpha: 0, duration: 1.3, delay: 0.2, ease: "power3.out" });
          const travel = speed * (isDesktop ? 4.5 : 2.5);
          const sway = isDesktop ? 26 : 14;
          const phase = i % 2 ? -1 : 1;
          const tilt = isDesktop ? 6 : 4;
          gsap.to(shape, {
            keyframes: {
              y: [0, travel * 0.25 + sway * phase, travel * 0.5 - sway * phase, travel * 0.75 + sway * phase, travel],
              rotation: [base, base + tilt * phase, base - tilt * phase * 0.6, base + tilt * phase * 0.5, base + tilt * phase * 0.3],
              scale: [1, 1.04, 1.07, 1.04, 1.02],
              easeEach: "sine.inOut",
            },
            ease: "none",
            scrollTrigger: { trigger: shape.parentElement, start: "top top", end: "bottom top", scrub: 1.4 },
          });
        });

        // 3. Coverflow: side posters rise in; on desktop the fan eases back as the hero scrolls away.
        const sideImgs = $$(".coverflow__slide:not(.coverflow__slide--active) img");
        const activeImg = $(".coverflow__slide--active img");
        const cover = gsap.timeline({ delay: 0.35, defaults: { ease: "power3.out" } });
        if (activeImg) cover.from(activeImg, { scale: 0.94, duration: 0.9 }, 0);
        if (sideImgs.length) cover.from(sideImgs, { autoAlpha: 0, y: 60, duration: 0.9, stagger: 0.08 }, 0.1);
        const stage = $(".coverflow");
        if (isDesktop && stage) {
          gsap.to(stage, {
            y: 50,
            scale: 0.95,
            ease: "none",
            scrollTrigger: { trigger: ".event-showcase", start: "top 35%", end: "bottom top", scrub: true },
          });
        }

        // 4. Rounded section panels grow into place (desktop).
        if (isDesktop) {
          $$(".events, .how-it-works").forEach((panel) => {
            gsap.fromTo(panel, { scale: 0.94 }, {
              scale: 1,
              ease: "none",
              scrollTrigger: { trigger: panel, start: "top bottom", end: "top 45%", scrub: true },
            });
          });
        }

        // 5. Section headings: lines slide up through a mask.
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

        // 6. Reveals, batched.
        const distance = isDesktop ? 40 : 24;
        const batchReveal = (targets: HTMLElement[], stagger: number) => {
          if (!targets.length) return;
          gsap.set(targets, { autoAlpha: 0, y: distance, transition: "none" });
          ScrollTrigger.batch(targets, {
            start: "top 88%",
            once: true,
            onEnter: (batch) =>
              gsap.to(batch, {
                autoAlpha: 1,
                y: 0,
                duration: 0.7,
                stagger,
                overwrite: true,
                clearProps: "transform,opacity,visibility",
                onComplete: () => restoreTransitions(batch),
              }),
          });
        };
        batchReveal($$("[data-reveal]"), 0.1);
        batchReveal($$(".events__grid > .event-card, .events__grid > .promo-card"), 0.1);
        batchReveal($$(".products__carousel .product-card"), 0.1);
        batchReveal($$(".testimonials__grid .testimonial"), 0.12);
        batchReveal($$(".steps__item"), 0.1);

        // 7. How it works: phones slide in; the connector fills and steps light up on scroll.
        const phones = $("[data-phones]");
        if (phones) {
          gsap.from(phones, {
            x: isDesktop ? 80 : 0,
            y: isDesktop ? 0 : 40,
            autoAlpha: 0,
            duration: 1,
            ease: "power3.out",
            scrollTrigger: { trigger: phones, start: "top 80%", once: true },
          });
        }
        const list = $("[data-steps]");
        if (list) {
          gsap.fromTo(list, { "--steps-progress": 0 }, {
            "--steps-progress": 1,
            ease: "none",
            scrollTrigger: { trigger: list, start: "top 70%", end: "bottom 60%", scrub: 0.4 },
          });
          $$(".steps__item").forEach((item, i) => {
            if (i === 0) return;
            item.classList.remove("steps__item--active");
            ScrollTrigger.create({
              trigger: item,
              start: "top 65%",
              onEnter: () => {
                item.classList.add("steps__item--active");
                gsap.fromTo(item.querySelector(".steps__num"), { scale: 0.7 }, {
                  scale: 1, duration: 0.5, ease: "back.out(2.5)", clearProps: "transform",
                });
              },
              onLeaveBack: () => item.classList.remove("steps__item--active"),
            });
          });
        }

        // 8. Stats count up once.
        $$("[data-count]").forEach((el) => {
          const end = Number(el.dataset.count);
          const decimals = Number(el.dataset.decimals) || 0;
          if (Number.isNaN(end)) return;
          const format = (v: number) =>
            v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
          const state = { v: 0 };
          const suffix = el.parentElement?.querySelector(".stats__suffix");
          el.textContent = format(0);
          const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 85%", once: true } });
          tl.to(state, {
            v: end,
            duration: 1.6,
            ease: "power1.out",
            onUpdate: () => { el.textContent = format(state.v); },
            onComplete: () => { el.textContent = format(end); },
          });
          if (suffix) tl.from(suffix, { scale: 0, rotation: -30, duration: 0.5, ease: "back.out(3)" }, "-=0.35");
        });

        // 9. Testimonial stars pop in.
        $$(".testimonials__grid .stars").forEach((row) => {
          gsap.from(row.children, {
            scale: 0,
            duration: 0.4,
            stagger: 0.06,
            ease: "back.out(3)",
            scrollTrigger: { trigger: row, start: "top 88%", once: true },
          });
        });

        // 10. App card: QR pops, phone swings up.
        const visual = $(".app-promo__visual");
        if (visual) {
          const tl = gsap.timeline({ scrollTrigger: { trigger: visual, start: "top 85%", once: true } });
          tl.from(visual.querySelector(".app-qr"), { scale: 0.85, autoAlpha: 0, duration: 0.6, ease: "back.out(1.8)" })
            .from(visual.querySelector(".app-promo__phone"), { y: 120, rotation: 10, autoAlpha: 0, duration: 0.9, ease: "power3.out" }, "-=0.35");
        }

        return () => {
          $$(".steps__item").forEach((item, i) => item.classList.toggle("steps__item--active", i === 0));
        };
      },
    );

    // Images and fonts change the layout after load; re-measure trigger positions.
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh, { once: true });
    document.fonts?.ready.then(refresh);

    return () => {
      window.removeEventListener("load", refresh);
      mm.revert();
    };
  }, [root, ready]);
}
