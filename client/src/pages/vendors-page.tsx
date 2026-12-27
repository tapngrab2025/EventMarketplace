import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { Event } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { usePageMotion } from "@/components/public/usePageMotion";
import { useHashScroll } from "@/components/public/useHashScroll";
import { FaqAccordion } from "@/components/public/FaqAccordion";
import { byOpenThenRecent, isOpen, isPublic } from "@/components/public/event-utils";
import { apiErrorMessage, EMAIL_RE, Field, PHONE_RE } from "@/components/public/FormField";
import shapeLeft from "@/assets/tgn/home/floating-element-1.png";
import shapeRight from "@/assets/tgn/home/floating-element-2.png";

const WHY = [
  { icon: "fa-cart-shopping", title: "Sell before doors open", text: "Open your menu early and start the day with orders already paid for." },
  { icon: "fa-qrcode", title: "One scan to hand over", text: "Scan the customer’s pickup pass, hand over the bag and serve the next person." },
  { icon: "fa-wallet", title: "Less cash to handle", text: "Customers pay online by card, Genie or FriMi, so there is less float to count." },
  { icon: "fa-boxes-stacked", title: "Stock that stays honest", text: "Update quantities as you sell. Sold-out items stop taking orders." },
  { icon: "fa-bell", title: "Alerts that clear the counter", text: "Mark an order as packed and the customer is told it is ready." },
  { icon: "fa-chart-line", title: "Know what worked", text: "See your best sellers and busiest hours, then plan the next event." },
];

const STEPS = [
  { title: "Apply", text: "Tell us what you sell and which events you want to join." },
  { title: "Build your menu", text: "Add photos, prices and stock. We check it before it goes live." },
  { title: "Print your QR", text: "Place the QR standee where customers can see it." },
  { title: "Sell and hand over", text: "Pack paid orders, scan passes and keep the line moving." },
];

const FIT = [
  { icon: "fa-book", title: "Books and stationery", text: "Reserve signed copies and bundles before they sell out." },
  { icon: "fa-mug-hot", title: "Food and drinks", text: "Let people order while they explore, then collect it hot." },
  { icon: "fa-palette", title: "Craft and fashion", text: "Hold one-of-a-kind pieces for the buyer who has paid." },
  { icon: "fa-gamepad", title: "Tech and gaming", text: "Run limited drops without a crowd at the booth." },
];

const CATEGORIES = [
  { value: "books", label: "Books and stationery" },
  { value: "food", label: "Food and drinks" },
  { value: "craft", label: "Craft and fashion" },
  { value: "tech", label: "Tech and gaming" },
  { value: "other", label: "Something else" },
];

const FAQS = [
  { q: "Do my customers need an app?", a: "No. They scan your QR code or open your menu in a browser, pay online and receive a pickup pass." },
  { q: "How do I get paid?", a: "Your sales, less the fee on your plan, are sent to the bank account you register. Payout timing is confirmed when your account is approved." },
  { q: "What if I run out of stock?", a: "Mark the item as sold out and it stops taking orders. If you can’t fulfil a paid order, the customer is refunded." },
  { q: "Can I still take walk-up customers?", a: "Yes. Tap Grab Now runs alongside your normal counter sales." },
];

type Fields = { name: string; businessName: string; email: string; phone: string; category: string; eventId: string; note: string };

function validate(f: Fields): Partial<Record<keyof Fields, string>> {
  return {
    name: f.name.trim() ? undefined : "Please enter your name.",
    businessName: f.businessName.trim() ? undefined : "Please enter your business name.",
    email: EMAIL_RE.test(f.email.trim()) ? undefined : "Enter a valid email address, e.g. name@example.com.",
    phone: PHONE_RE.test(f.phone.trim()) ? undefined : "Enter a valid mobile number, e.g. 077 123 4567.",
    category: f.category ? undefined : "Choose what you sell.",
  };
}

const ApplyLink = () => (
  <a className="btn-tgn btn-tgn--orange" href="#apply">
    Apply for a stall <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
  </a>
);

function ApplyForm() {
  const { user } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);
  const { data: events } = useQuery<Event[]>({ queryKey: ["/api/events"] });
  // Only events that haven't finished are worth applying for.
  const upcoming = useMemo(
    () => (events ?? []).filter((e) => isPublic(e) && isOpen(e)).sort(byOpenThenRecent),
    [events],
  );
  const [f, setF] = useState<Fields>({
    name: "",
    businessName: "",
    email: user?.email ?? "",
    phone: "",
    category: "",
    eventId: "",
    note: "",
  });
  const [website, setWebsite] = useState(""); // honeypot, hidden from people
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [status, setStatus] = useState("");

  const send = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/vendor-applications", {
        name: f.name.trim(),
        businessName: f.businessName.trim(),
        email: f.email.trim(),
        phone: f.phone.trim(),
        category: f.category,
        eventId: f.eventId ? Number(f.eventId) : null,
        note: f.note.trim() || null,
        website,
      });
    },
    onSuccess: () => {
      setStatus("");
      setF((v) => ({ ...v, note: "" }));
    },
    onError: (err: Error) => setStatus(apiErrorMessage(err, "We couldn’t send your application. Please try again.")),
  });

  const set = (key: keyof Fields, value: string) => {
    const next = { ...f, [key]: value };
    setF(next);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: validate(next)[key] }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(f);
    setErrors(found);
    const first = (Object.keys(found) as (keyof Fields)[]).find((k) => found[k]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return setStatus("Please fix the highlighted fields.");
    }
    setStatus("");
    send.mutate();
  };

  if (send.isSuccess) {
    return (
      <div className="form-card" data-reveal>
        <div className="tgn-sent" role="status" tabIndex={-1} ref={(el) => el?.focus()}>
          <span className="feature-card__icon"><i className="fa-solid fa-check" aria-hidden="true" /></span>
          <h3 className="tgn-sent__title">Application sent</h3>
          <p>Thanks, {f.name.trim().split(/\s+/)[0]}. We’ll get back to you at {f.email.trim()} about your stall.</p>
          <button className="btn-tgn btn-tgn--outline" type="button" onClick={() => send.reset()}>
            Send another application
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="form-card" data-reveal>
      <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
        <Field id="v-name" name="name" label="Your name" autoComplete="name" required
          value={f.name} error={errors.name} onChange={(e) => set("name", e.target.value)} />
        <Field id="v-business" name="businessName" label="Business name" autoComplete="organization" required
          value={f.businessName} error={errors.businessName} onChange={(e) => set("businessName", e.target.value)} />
        <Field id="v-email" name="email" label="Email address" type="email" autoComplete="email" required
          value={f.email} error={errors.email} onChange={(e) => set("email", e.target.value)} />
        <Field id="v-phone" name="phone" label="Mobile number" type="tel" autoComplete="tel" required
          value={f.phone} error={errors.phone} onChange={(e) => set("phone", e.target.value)} />

        <div className="form-field">
          <label className="form-field__label" htmlFor="v-type">What do you sell?</label>
          <select
            className="form-field__control"
            id="v-type"
            name="category"
            required
            aria-invalid={!!errors.category}
            aria-describedby={errors.category ? "v-type-error" : undefined}
            value={f.category}
            onChange={(e) => set("category", e.target.value)}
          >
            <option value="">Choose one</option>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          {errors.category && <p className="form-field__error" id="v-type-error">{errors.category}</p>}
        </div>

        <div className="form-field">
          <label className="form-field__label" htmlFor="v-event">
            Preferred event <span className="form-field__optional">(optional)</span>
          </label>
          <select className="form-field__control" id="v-event" name="eventId" value={f.eventId}
            onChange={(e) => set("eventId", e.target.value)}>
            <option value="">Not sure yet</option>
            {upcoming.map((e) => <option key={e.id} value={String(e.id)}>{e.name}</option>)}
          </select>
        </div>

        <div className="form-field form-field--full">
          <label className="form-field__label" htmlFor="v-note">
            Tell us about your stall <span className="form-field__optional">(optional)</span>
          </label>
          <textarea className="form-field__control form-field__control--area" rows={5} id="v-note" name="note"
            maxLength={2000} value={f.note} onChange={(e) => set("note", e.target.value)} />
        </div>

        {/* Bots fill in every field; people never see this one. */}
        <div className="visually-hidden" aria-hidden="true">
          <label htmlFor="v-website">Website</label>
          <input id="v-website" name="website" tabIndex={-1} autoComplete="off"
            value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>

        <div className="form-field form-field--full">
          <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={send.isPending}>
            {send.isPending ? "Sending…" : "Send application"}
          </button>
          <p className="form-status" role="status">{status}</p>
        </div>
      </form>
    </div>
  );
}

/** Sell with us (tabgrabnow/vendors.html): the pitch to vendors and the stall application. */
export default function VendorsPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageMotion(rootRef, true);

  useHashScroll();

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero" aria-labelledby="page-title">
        <img className="page-hero__shape page-hero__shape--left" src={shapeLeft} width={571} height={367} alt="" />
        <img className="page-hero__shape page-hero__shape--right" src={shapeRight} width={965} height={1024} alt="" />
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>Sell with us</span>
          <h1 className="page-hero__title" id="page-title" data-split>
            Sell more. <span className="section-title__accent">Queue less.</span>
          </h1>
          <p className="page-hero__lead" data-reveal>
            Put your stall online, take paid pre-orders before the doors open and hand over each order with one quick scan.
          </p>
          <div className="page-hero__actions" data-reveal>
            <ApplyLink />
            <Link className="btn-tgn btn-tgn--outline" href="/pricing">See pricing</Link>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="why-title">
        <div className="tgn-container">
          <div className="section-head">
            <span className="eyebrow" data-reveal>Why vendors join</span>
            <h2 className="section-title section-head__title" id="why-title" data-split>
              A busier stall, <span className="section-title__accent">not a longer line</span>
            </h2>
            <p className="section-head__lead" data-reveal>
              Queues cost you sales. Tap Grab Now moves ordering and payment to the customer’s phone, so your team can
              focus on packing and selling.
            </p>
          </div>
          <div className="feature-grid feature-grid--3">
            {WHY.map((c) => (
              <article className="feature-card" data-reveal key={c.title}>
                <span className="feature-card__icon"><i className={`fa-solid ${c.icon}`} aria-hidden="true" /></span>
                <h3 className="feature-card__title">{c.title}</h3>
                <p className="feature-card__text">{c.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="panel panel--navy" aria-labelledby="setup-title">
        <div className="tgn-container panel__grid">
          <div>
            <div className="section-head">
              <span className="eyebrow eyebrow--orange" data-reveal>Getting started</span>
              <h2 className="section-title section-head__title" id="setup-title" data-split>
                From sign-up <span className="section-title__accent">to first sale</span>
              </h2>
            </div>
            <p className="panel__lead" data-reveal>
              You need a phone, your product list and a spot at an event. There is no till to buy and no app for your
              customers to install.
            </p>
            <div className="panel__actions" data-reveal><ApplyLink /></div>
          </div>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li className={`steps__item${i === 0 ? " steps__item--active" : ""}`} key={s.title}>
                <span className="steps__num" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3 className="steps__title">{s.title}</h3>
                  <p className="steps__text">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="fit-title">
        <div className="tgn-container">
          <div className="section-head">
            <span className="eyebrow" data-reveal>Who it’s for</span>
            <h2 className="section-title section-head__title" id="fit-title" data-split>
              Made for every <span className="section-title__accent">kind of stall</span>
            </h2>
          </div>
          <div className="feature-grid feature-grid--4">
            {FIT.map((c) => (
              <article className="feature-card" data-reveal key={c.title}>
                <span className="feature-card__icon"><i className={`fa-solid ${c.icon}`} aria-hidden="true" /></span>
                <h3 className="feature-card__title">{c.title}</h3>
                <p className="feature-card__text">{c.text}</p>
              </article>
            ))}
          </div>
          {/* Placeholder quote from the design mock-up: replace with a real vendor's words before launch. */}
          <figure className="quote-card" data-reveal>
            <blockquote className="quote-card__text">
              <p>
                “One QR standee on our counter doubled pre-orders in a single weekend. No extra staff, no cash float and
                payouts the next working day.”
              </p>
            </blockquote>
            <figcaption className="quote-card__author">
              <span className="testimonial__avatar testimonial__avatar--orange" aria-hidden="true">RF</span>
              <span>
                <cite className="testimonial__name">Ruwan Fernando</cite>
                <span className="testimonial__role">Vendor · Roast &amp; Grind, Stall F-09</span>
              </span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="section section--sky" id="apply" aria-labelledby="apply-title">
        <div className="tgn-container split">
          <div>
            <div className="section-head">
              <span className="eyebrow" data-reveal>Apply now</span>
              <h2 className="section-title section-head__title" id="apply-title" data-split>Claim your stall</h2>
              <p className="section-head__lead" data-reveal>
                Share a few details and tell us where you’d like to sell. Applying is free and does not commit you to a
                plan.
              </p>
            </div>
            <ul className="check-list" data-reveal>
              <li><i className="fa-solid fa-check" aria-hidden="true" /> Free Starter plan</li>
              <li><i className="fa-solid fa-check" aria-hidden="true" /> Help with your first menu</li>
              <li><i className="fa-solid fa-check" aria-hidden="true" /> No long contract</li>
            </ul>
          </div>
          <ApplyForm />
        </div>
      </section>

      <section className="section" aria-labelledby="vfaq-title">
        <div className="tgn-container narrow">
          <div className="section-head section-head--center">
            <span className="eyebrow" data-reveal>Vendor questions</span>
            <h2 className="section-title section-head__title" id="vfaq-title" data-split>Good to know</h2>
          </div>
          <FaqAccordion items={FAQS} />
        </div>
      </section>

      <section className="cta-band" aria-labelledby="cta-title">
        <div className="tgn-container">
          <div className="cta-band__card" data-reveal>
            <div>
              <h2 className="cta-band__title" id="cta-title">Ready for your next event?</h2>
              <p className="cta-band__text">Open your stall online and start taking pre-orders.</p>
            </div>
            <div className="cta-band__actions"><ApplyLink /></div>
          </div>
        </div>
      </section>
    </div>
  );
}
