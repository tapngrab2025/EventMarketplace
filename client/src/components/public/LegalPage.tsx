import { useRef, type ReactNode } from "react";
import { usePageMotion } from "@/components/public/usePageMotion";
import { useHashScroll } from "@/components/public/useHashScroll";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** The design's legal layout (terms.html, privacy.html): plain hero, contents list, sections. */
export function LegalPage({ title, lead, sections }: { title: string; lead: string; sections: LegalSection[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageMotion(rootRef, true);
  useHashScroll();

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero page-hero--plain" aria-labelledby="page-title">
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>Legal</span>
          <h1 className="page-hero__title" id="page-title" data-split>{title}</h1>
          <p className="page-hero__lead" data-reveal>{lead}</p>
        </div>
      </section>

      <section className="legal" aria-label={title}>
        <div className="tgn-container legal__grid">
          <nav className="legal__toc" aria-label="On this page">
            <h2 className="legal__toc-title">On this page</h2>
            <ol>
              {sections.map((s) => (
                <li key={s.id}>
                  {/* A plain anchor: the browser scrolls and the address keeps the #section. */}
                  <a href={`#${s.id}`}>{s.title}</a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="tgn-prose tgn-prose--legal">
            {sections.map((s) => (
              <section id={s.id} key={s.id}>
                <h2>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
