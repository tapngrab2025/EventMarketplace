import type { ReactNode } from "react";
import * as Accordion from "@radix-ui/react-accordion";

/** `text` is the answer as plain words, for searching when `a` contains links. */
export type Faq = { q: string; a: ReactNode; text?: string };

/**
 * The design's FAQ list: one answer open at a time. The first starts open unless
 * `startClosed` is set. Items are keyed by question, so filtering the list keeps the
 * right one open.
 */
export function FaqAccordion({ items, startClosed = false }: { items: Faq[]; startClosed?: boolean }) {
  return (
    <Accordion.Root
      className="accordion faq__accordion"
      type="single"
      collapsible
      defaultValue={startClosed ? undefined : items[0]?.q}
    >
      {items.map((item) => (
        <Accordion.Item className="accordion-item faq__item" value={item.q} key={item.q}>
          <Accordion.Header asChild>
            <h3 className="m-0">
              <Accordion.Trigger className="faq__button">
                {item.q}
                <i className="fa-solid fa-chevron-down faq__button-icon" aria-hidden="true" />
              </Accordion.Trigger>
            </h3>
          </Accordion.Header>
          <Accordion.Content className="tgn-accordion-content">
            <p className="faq__answer">{item.a}</p>
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
