import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { usePageMotion } from "@/components/public/usePageMotion";
import { FaqAccordion, type Faq } from "@/components/public/FaqAccordion";
import shapeLeft from "@/assets/tgn/home/floating-element-1.png";
import shapeRight from "@/assets/tgn/home/floating-element-2.png";

/*
 * Answers follow tabgrabnow/help.html, changed where the app works differently: checkout
 * needs an account, you can pay at the counter, there's no password-reset email yet and
 * customers cancel through support rather than a button.
 */
const TOPICS: { title: string; icon: string; items: Faq[] }[] = [
  {
    title: "Orders and pickup",
    icon: "fa-bag-shopping",
    items: [
      {
        q: "How do I collect my order?",
        a: (
          <>
            Open your pickup pass in <Link href="/profile?tab=passes">your account</Link> and show it at the stall
            counter. The vendor scans it and hands over your packed order.
          </>
        ),
        text: "Open your pickup pass in your account and show it at the stall counter. The vendor scans it and hands over your packed order.",
      },
      {
        q: "Can I order from multiple stalls at once?",
        a: "Yes. Add items from as many stalls as you like and pay once at checkout. Each stall issues its own pickup pass, so you can collect in any order that suits you.",
      },
      {
        q: "What if I can’t make it to the event?",
        a: (
          <>
            <Link href="/contact?topic=order">Contact us</Link> before the stall packs your order and we’ll cancel it for
            a full refund. If it is already packed, ask the stall about a later collection.
          </>
        ),
        text: "Contact us before the stall packs your order and we’ll cancel it for a full refund. If it is already packed, ask the stall about a later collection. cancel",
      },
      {
        q: "Can someone else collect for me?",
        a: "Yes. Share your pickup pass with them. Anyone with the pass can collect, so only send it to someone you trust.",
      },
    ],
  },
  {
    title: "Payments and refunds",
    icon: "fa-wallet",
    items: [
      {
        q: "Which payment methods are accepted?",
        a: "Pay online through PayHere with a Visa, Mastercard or American Express card, or with Genie or FriMi. You can also choose to pay at the counter when you collect. All prices are shown and charged in LKR.",
      },
      {
        q: "How do I get a refund?",
        a: (
          <>
            Refunds for cancelled or unfulfilled orders go back to your original payment method within 5 to 7 working
            days. <Link href="/terms#refunds">Read the refund policy</Link>.
          </>
        ),
        text: "Refunds for cancelled or unfulfilled orders go back to your original payment method within 5 to 7 working days. Read the refund policy.",
      },
      {
        q: "My payment failed. Was I charged?",
        a: (
          <>
            A failed payment doesn’t complete your order. If your bank shows a pending amount, it is normally released by
            the bank. <Link href="/contact?topic=order">Contact us</Link> if it stays.
          </>
        ),
        text: "A failed payment doesn’t complete your order. If your bank shows a pending amount, it is normally released by the bank. Contact us if it stays.",
      },
    ],
  },
  {
    title: "Your account",
    icon: "fa-user",
    items: [
      {
        q: "Do I need an account?",
        a: (
          <>
            Yes, to check out. Your cart is kept while you browse and comes with you when you{" "}
            <Link href="/register">create an account</Link> or log in. Your account keeps your orders and pickup passes
            together.
          </>
        ),
        text: "Yes, to check out. Your cart is kept while you browse and comes with you when you create an account or log in. Your account keeps your orders and pickup passes together. sign up register",
      },
      {
        q: "I forgot my password",
        a: (
          <>
            Password reset by email isn’t available yet. <Link href="/contact?topic=account">Contact us</Link> from the
            email address on your account and we’ll help you get back in.
          </>
        ),
        text: "Password reset by email isn’t available yet. Contact us from the email address on your account and we’ll help you get back in. reset login",
      },
      {
        q: "How do I delete my account?",
        a: (
          <>
            Send us a request from your registered email address through the{" "}
            <Link href="/contact?topic=account">contact page</Link>.
          </>
        ),
        text: "Send us a request from your registered email address through the contact page.",
      },
    ],
  },
  {
    title: "Selling at events",
    icon: "fa-store",
    items: [
      {
        q: "How do I become a vendor?",
        a: (
          <>
            <Link href="/vendors#apply">Send an application</Link> with your business details and the events you’re
            interested in.
          </>
        ),
        text: "Send an application with your business details and the events you’re interested in. vendor stall sell",
      },
      {
        q: "What does it cost?",
        a: (
          <>
            You can start free and pay a small fee per order. <Link href="/pricing">Compare plans</Link>.
          </>
        ),
        text: "You can start free and pay a small fee per order. Compare plans. pricing",
      },
      {
        q: "Can I list my own event?",
        a: (
          <>
            Yes. <Link href="/contact?topic=event">Tell us about your event</Link> and we’ll talk through the options.
          </>
        ),
        text: "Yes. Tell us about your event and we’ll talk through the options. organiser",
      },
    ],
  },
];

const matches = (item: Faq, words: string[]) => {
  const hay = `${item.q} ${item.text ?? (typeof item.a === "string" ? item.a : "")}`.toLowerCase();
  return words.every((w) => hay.includes(w));
};

/** Help centre (tabgrabnow/help.html) with a live search across every question. */
export default function HelpPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  usePageMotion(rootRef, true);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const topics = useMemo(
    () => TOPICS.map((t) => ({ ...t, items: t.items.filter((i) => matches(i, words)) })).filter((t) => t.items.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q],
  );
  const total = topics.reduce((n, t) => n + t.items.length, 0);

  // Keep ?q= in the address so a search can be shared.
  useEffect(() => {
    const url = q.trim() ? `/help?q=${encodeURIComponent(q.trim())}` : "/help";
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
  }, [q]);

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero" aria-labelledby="page-title">
        <img className="page-hero__shape page-hero__shape--left" src={shapeLeft} width={571} height={367} alt="" />
        <img className="page-hero__shape page-hero__shape--right" src={shapeRight} width={965} height={1024} alt="" />
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>Help centre</span>
          <h1 className="page-hero__title" id="page-title" data-split>
            Got questions? <span className="section-title__accent">We’ve got answers.</span>
          </h1>
          <p className="page-hero__lead" data-reveal>Search the help centre or choose a topic below.</p>
          <div className="page-hero__actions" data-reveal>
            <div className="listing__search help-search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <label className="visually-hidden" htmlFor="help-q">Search help</label>
              <input
                ref={inputRef}
                className="listing__input"
                id="help-q"
                type="search"
                placeholder="Try “refund” or “pickup pass”"
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="section section--tight" aria-label="Help topics">
        <div className="tgn-container narrow">
          <p className="visually-hidden" role="status">
            {words.length ? `${total} ${total === 1 ? "answer" : "answers"} found` : ""}
          </p>
          {topics.map((topic) => (
            <div className="help-topic" key={topic.title}>
              <h2 className="help-topic__title">
                <span className="feature-card__icon"><i className={`fa-solid ${topic.icon}`} aria-hidden="true" /></span>{" "}
                {topic.title}
              </h2>
              <FaqAccordion items={topic.items} startClosed />
            </div>
          ))}
          {total === 0 && (
            <div className="empty-state">
              <h2 className="empty-state__title">No answers found</h2>
              <p>Try a different word, or send us your question.</p>
              <div className="tgn-empty-actions">
                <button className="btn-tgn btn-tgn--outline" type="button" onClick={() => { setQ(""); inputRef.current?.focus(); }}>
                  Clear search
                </button>
                <Link className="btn-tgn btn-tgn--orange" href="/contact">Contact us</Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="cta-band" aria-labelledby="cta-title">
        <div className="tgn-container">
          <div className="cta-band__card" data-reveal>
            <div>
              <h2 className="cta-band__title" id="cta-title">Still stuck?</h2>
              <p className="cta-band__text">Send us a message and we’ll help you sort it out.</p>
            </div>
            <div className="cta-band__actions">
              <Link className="btn-tgn btn-tgn--orange" href="/contact">
                Contact us <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
