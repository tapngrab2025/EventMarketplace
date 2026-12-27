import { useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import * as Accordion from "@radix-ui/react-accordion";
import type { Event, Product, Stall } from "@shared/schema";
import { Carousel } from "@/components/public/Carousel";
import { Coverflow } from "@/components/public/Coverflow";
import { ProductCard } from "@/components/public/ProductCard";
import { useHomeMotion } from "@/components/public/home/useHomeMotion";
import shapeLeft from "@/assets/tgn/home/floating-element-1.png";
import shapeRight from "@/assets/tgn/home/floating-element-2.png";
import phonesImage from "@/assets/tgn/home/how-it-works-phones.webp";
import appQr from "@/assets/tgn/home/app-download-qr.png";
import appPhone from "@/assets/tgn/home/app-promo-phone.webp";
import {
  categoryLabel,
  formatDateRange,
  isOpen,
  posterFallback,
  showFallback,
} from "@/components/public/event-utils";

/**
 * Events shown on the home page: current and upcoming ones first (soonest first). If there are
 * fewer than `min`, the most recent past events fill in, marked as ended.
 */
function pickEvents(events: Event[] | undefined, min: number) {
  const now = Date.now();
  const approved = (events ?? []).filter((e) => e.approved && !e.archived);
  const open = approved
    .filter((e) => isOpen(e, now))
    .sort((a, b) => +new Date(a.startDate) - +new Date(b.startDate));
  const past = approved
    .filter((e) => !isOpen(e, now))
    .sort((a, b) => +new Date(b.endDate) - +new Date(a.endDate));
  return [...open, ...past.slice(0, Math.max(0, min - open.length))];
}

/* ---------- Sections ---------- */

function Hero({ events }: { events: Event[] }) {
  const [, setLocation] = useLocation();
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const showcase = events.slice(0, 5);
  const current = showcase[active] ?? showcase[0];

  const cities = useMemo(
    () => Array.from(new Set(events.map((e) => e.city?.trim()).filter(Boolean) as string[])).sort(),
    [events]
  );

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (city) params.set("location", city);
    const qs = params.toString();
    setLocation(qs ? `/events?${qs}` : "/events");
  };

  return (
    <section className="hero" aria-labelledby="hero-title">
      <img className="hero__shape hero__shape--left" src={shapeLeft} width={571} height={367} alt="" data-parallax="-40" data-rotate="-90" />
      <img className="hero__shape hero__shape--right" src={shapeRight} width={965} height={1024} alt="" data-parallax="40" data-rotate="0" />
      <div className="tgn-container hero__content">
        <h1 className="hero__title" id="hero-title">
          <span className="hero__title-line">Skip the queue.</span>
          <span className="hero__title-line hero__title-line--accent">Pre-order with TapGrabNow.</span>
        </h1>
        <p className="hero__lead" data-hero-fade>
          Heading to a book fair or concert in Sri Lanka? Pre-order books or official merch on TapGrabNow and
          collect them at the event. Running a stall? Take orders online and have them ready for pickup.
        </p>
        <form className="hero-search" role="search" onSubmit={onSearch} data-hero-fade>
          <div className="hero-search__field">
            <i className="fa-solid fa-magnifying-glass hero-search__icon" aria-hidden="true" />
            <label className="visually-hidden" htmlFor="search-query">Search events</label>
            <input
              className="hero-search__input"
              id="search-query"
              type="search"
              placeholder="Search events..."
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="hero-search__field hero-search__field--location">
            <i className="fa-solid fa-location-dot hero-search__icon hero-search__icon--pin" aria-hidden="true" />
            <label className="visually-hidden" htmlFor="search-location">Location</label>
            <select className="hero-search__select" id="search-location" value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">All Locations</option>
              {cities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <button className="btn-tgn btn-tgn--navy hero-search__submit" type="submit">
            Search <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
          </button>
        </form>
      </div>

      {current && (
        <div className="event-showcase" aria-roledescription="carousel" aria-label="Featured events">
          <Coverflow
            slides={showcase.map((e) => ({ key: e.id, title: e.name, image: e.imageUrl, alt: `${e.name} poster` }))}
            active={active}
            onChange={setActive}
            fallbackImage={posterFallback}
          />
          <div className="tgn-container">
            <h2 className="event-showcase__title" aria-live="polite">{current.name}</h2>
            <div className="event-showcase__actions">
              <Link className="btn-tgn btn-tgn--navy" href={`/event/${current.id}`}>
                Browse the stalls <i className="fa-solid fa-chevron-right btn-tgn__icon" aria-hidden="true" />
              </Link>
              <Link className="btn-tgn btn-tgn--outline" href="/events">
                View all events <i className="fa-solid fa-chevron-right btn-tgn__icon" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function EventBadge({ event }: { event: Event }) {
  const now = Date.now();
  if (!isOpen(event, now)) {
    return <span className="media-badge media-badge--top media-badge--dark">Event ended</span>;
  }
  const live = +new Date(event.startDate) <= now;
  return (
    <span className="media-badge media-badge--top media-badge--live">
      {live ? "Happening now" : "Pre-orders open"}
    </span>
  );
}

function EventsSection({ events, stallCounts }: { events: Event[]; stallCounts: Map<number, number> }) {
  const [filter, setFilter] = useState<string>("all");
  const categories = useMemo(() => Array.from(new Set(events.map((e) => e.eventCategory))), [events]);
  const shown = events.filter((e) => filter === "all" || e.eventCategory === filter).slice(0, 4);
  const [featured, ...rest] = shown;
  const anyOpen = events.some((e) => isOpen(e, Date.now()));

  return (
    <section className="events" id="events" aria-labelledby="events-title">
      <div className="tgn-container">
        <div className="events__head">
          <div>
            <span className="eyebrow" data-reveal>Events in Sri Lanka</span>
            <h2 className="section-title events__title" id="events-title" data-split>
              {anyOpen ? "Current and " : "Recent "}
              <span className="section-title__accent">{anyOpen ? "upcoming events" : "events"}</span>
            </h2>
          </div>
          {categories.length > 1 && (
            <div className="chip-scroller">
              <ul className="events__filters chip-scroller__list" aria-label="Filter events by category" data-reveal>
                {["all", ...categories].map((c) => (
                  <li key={c}>
                    <button
                      className={`chip${filter === c ? " chip--active" : ""}`}
                      type="button"
                      aria-pressed={filter === c}
                      onClick={() => setFilter(c)}
                    >
                      {c === "all" ? "All" : categoryLabel(c)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="events__grid">
          {featured && (
            <article className="event-card event-card--featured">
              <div className="event-card__media">
                <EventBadge event={featured} />
                <img
                  src={featured.coverImageUrl || featured.imageUrl}
                  width={650}
                  height={580}
                  alt=""
                  loading="lazy"
                  onError={showFallback}
                />
              </div>
              <div className="event-card__body">
                <h3 className="event-card__feature-title">{featured.name}</h3>
                <div className="event-card__actions">
                  <Link className="btn-tgn btn-tgn--orange" href={`/event/${featured.id}`}>Browse the stalls</Link>
                  <Link className="btn-tgn btn-tgn--white" href="/events">All events</Link>
                </div>
              </div>
            </article>
          )}

          {rest.map((event) => {
            const stalls = stallCounts.get(event.id) ?? 0;
            return (
              <article className="event-card" key={event.id}>
                <div className="event-card__media">
                  <EventBadge event={event} />
                  {stalls > 0 && (
                    <span className="media-badge media-badge--bottom media-badge--dark">
                      {stalls} {stalls === 1 ? "stall" : "stalls"}
                    </span>
                  )}
                  <img
                    src={event.coverImageUrl || event.imageUrl}
                    width={692}
                    height={340}
                    alt=""
                    loading="lazy"
                    onError={showFallback}
                  />
                </div>
                <div className="event-card__body">
                  {event.city && <span className="event-card__region">{event.city}</span>}
                  <h3 className="event-card__title">
                    <Link className="event-card__link" href={`/event/${event.id}`}>{event.name}</Link>
                  </h3>
                  <span className="event-card__venue">
                    <i className="fa-regular fa-calendar" aria-hidden="true" /> {formatDateRange(event.startDate, event.endDate)}
                  </span>
                  <span className="event-card__venue">
                    <i className="fa-solid fa-location-dot" aria-hidden="true" /> {event.location}
                  </span>
                  <span className="event-card__cta" aria-hidden="true">Browse the stalls</span>
                </div>
              </article>
            );
          })}

          <aside className="promo-card" aria-labelledby="promo-title">
            <div>
              <p className="promo-card__eyebrow">For event vendors</p>
              <h3 className="promo-card__title" id="promo-title">Try a pickup pilot at your stall</h3>
            </div>
            <Link className="btn-tgn btn-tgn--orange promo-card__action" href="/vendors">Run a pilot</Link>
          </aside>

          {!featured && (
            <p className="events__empty">
              No events are open for orders right now. <a href="#newsletter">Join the drop list</a> to hear as
              soon as new dates are announced.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function TrendingSection({ products, stalls }: { products: Product[]; stalls: Map<number, Stall> }) {
  if (!products.length) return null;
  return (
    <section className="products" id="trending" aria-labelledby="trending-title">
      <div className="tgn-container">
        <div className="products__head">
          <div>
            <span className="eyebrow eyebrow--orange" data-reveal>Stall best sellers</span>
            <h2 className="section-title products__title" id="trending-title" data-split>Trending this week</h2>
          </div>
          <Link className="btn-tgn btn-tgn--outline" href="/products" data-reveal>
            View all products <i className="fa-solid fa-chevron-right btn-tgn__icon" aria-hidden="true" />
          </Link>
        </div>
        <Carousel
          className="products__carousel"
          label="products"
          responsive={{
            0: { items: 1, stagePadding: 32, margin: 16 },
            576: { items: 2, stagePadding: 0 },
            992: { items: 3 },
            1200: { items: 4 },
          }}
        >
          {products.map((p) => (
            <ProductCard key={p.id} product={p} stall={stalls.get(p.stallId)} />
          ))}
        </Carousel>
      </div>
    </section>
  );
}

const STEPS = [
  { title: "Scan the stall QR", text: "Point your camera at the counter sign or stall standee." },
  { title: "Order from the live menu", text: "See real-time stock and add items to your cart in one tap." },
  { title: "Pay and receive your pass", text: "Pay by card, Genie or FriMi. Your QR pass is issued instantly." },
  { title: "Collect at the counter", text: "Get notified when your order is packed, show your pass and go." },
];

function HowItWorks({ demoHref }: { demoHref: string }) {
  return (
    <section className="how-it-works" id="how-it-works" aria-labelledby="how-title">
      <div className="tgn-container">
        <div className="how-it-works__grid">
          <div>
            <span className="eyebrow eyebrow--orange" data-reveal>Scan · Order · Grab</span>
            <h2 className="section-title how-it-works__title" id="how-title" data-split>
              Point. Scan. <span className="section-title__accent">Skip the queue.</span>
            </h2>
            <p className="how-it-works__lead" data-reveal>
              Every Tap Grab Now stall carries a unique QR code. Visitors scan it with their phone camera, order
              from the live menu, pay in LKR and collect with a pickup pass. No app download, no line.
            </p>
            <ol className="steps" data-steps>
              {STEPS.map((step, i) => (
                <li className={`steps__item${i === 0 ? " steps__item--active" : ""}`} key={step.title}>
                  <span className="steps__num" aria-hidden="true">{i + 1}</span>
                  <div>
                    <h3 className="steps__title">{step.title}</h3>
                    <p className="steps__text">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="how-it-works__actions" data-reveal>
              <Link className="btn-tgn btn-tgn--orange" href={demoHref}>
                Try a demo scan <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
              </Link>
              <Link className="btn-tgn btn-tgn--ghost-light" href="/help">How pickup works</Link>
            </div>
          </div>
          <div className="how-it-works__visual" data-phones>
            <img
              src={phonesImage}
              width={711}
              height={877}
              alt="Phone screens showing a stall QR being scanned, a stall menu, payment confirmation and a pickup pass"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

// The figures, rating and reviews below are the design mock-up's sample content. Replace them with
// real numbers and real quotes (with the people's consent) before launch.
const STATS = [
  { label: "Events hosted", count: 120, decimals: 0, suffix: "+", text: "events powered across Sri Lanka" },
  { label: "Stalls", count: 3400, decimals: 0, suffix: "+", text: "vendor stalls selling on Tap Grab Now" },
  { label: "Check-in time", count: 1.8, decimals: 1, suffix: "s", text: "average QR check-in time at pickup" },
  { label: "Fast collection rate", count: 92, decimals: 0, suffix: "%", text: "of orders collected within 2 minutes" },
];

function Stats() {
  return (
    <section className="stats" aria-label="Tap Grab Now in numbers">
      <div className="tgn-container">
        <dl className="stats__card" data-reveal>
          {STATS.map((s) => (
            <div className="stats__item" key={s.label}>
              <dt className="visually-hidden">{s.label}</dt>
              <dd className="m-0">
                <span className="stats__value">
                  <span data-count={s.count} data-decimals={s.decimals || undefined}>
                    {s.count.toLocaleString("en-US", { minimumFractionDigits: s.decimals })}
                  </span>
                  <span className="stats__suffix">{s.suffix}</span>
                </span>
                <span className="stats__label">{s.text}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const TESTIMONIALS = [
  {
    quote: "I pre-ordered a signed copy on the way to BMICH and collected it in under a minute. No queue, no cash and no stress.",
    name: "Nethmi Perera",
    role: "Visitor · Colombo Intl. Book Fair",
    initials: "NP",
    avatar: "",
    highlight: false,
  },
  {
    quote: "One QR standee on our counter doubled pre-orders in a single weekend. No extra staff, no cash float and payouts the next working day.",
    name: "Ruwan Fernando",
    role: "Vendor · Roast & Grind, Stall F-09",
    initials: "RF",
    avatar: "testimonial__avatar--orange",
    highlight: true,
  },
  {
    quote: "Our smoothest event to date. Visitors ordered ahead, the corridors stayed clear and vendors reported higher sales per hour.",
    name: "Ayesha de Silva",
    role: "Organiser · Galle Literary Festival",
    initials: "AS",
    avatar: "testimonial__avatar--deep",
    highlight: false,
  },
];

function Stars({ label }: { label?: string }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  return (
    <span className="stars" {...a11y}>
      {Array.from({ length: 5 }, (_, i) => (
        <i className="fa-solid fa-star" key={i} />
      ))}
    </span>
  );
}

function Testimonials() {
  return (
    <section className="testimonials" aria-labelledby="testimonials-title">
      <div className="tgn-container">
        <div>
          <span className="eyebrow" data-reveal>Trusted at every stall</span>
          <h2 className="section-title testimonials__title" id="testimonials-title" data-split>
            Fewer queues. <span className="section-title__accent section-title__accent--inline">More smiles.</span>
          </h2>
          <p className="testimonials__rating" data-reveal>
            <Stars /> Rated 4.8 / 5 from 2,100+ visitor and vendor reviews
          </p>
        </div>
        <Carousel
          className="testimonials__grid"
          label="reviews"
          nav
          responsive={{ 0: { items: 1, margin: 16 }, 768: { items: 2 }, 992: { items: 3, margin: 32 } }}
        >
          {TESTIMONIALS.map((t) => (
            <figure className={`testimonial${t.highlight ? " testimonial--highlight" : ""}`} key={t.name}>
              <Stars label="5 out of 5 stars" />
              <blockquote className="testimonial__quote">
                <p>“{t.quote}”</p>
              </blockquote>
              <figcaption className="testimonial__author">
                <span className={`testimonial__avatar ${t.avatar}`} aria-hidden="true">{t.initials}</span>
                <span>
                  <cite className="testimonial__name">{t.name}</cite>
                  <span className="testimonial__role">{t.role}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </Carousel>
      </div>
    </section>
  );
}

const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: "How do I collect my order?",
    a: "Open your QR pickup pass and show it at the Tap Grab Now pickup point on the stall counter. The vendor scans it in about two seconds and hands over your packed order straight away.",
  },
  {
    q: "What if I can't make it to the event?",
    a: "You can cancel any order that has not yet been packed and receive a full refund from your order history. If your order is already packed, message the stall in the app to arrange a later collection where the vendor offers one.",
  },
  {
    q: "Can I order from multiple stalls at once?",
    a: "Yes. Add items from as many stalls as you like and pay once at checkout. Each stall issues its own pickup pass, so you can collect in any order that suits you.",
  },
  {
    q: "Which payment methods are accepted?",
    a: "We accept Visa, Mastercard and American Express cards, plus Genie and FriMi wallets. All prices are shown and charged in LKR, and your pickup pass is issued as soon as payment completes.",
  },
  {
    q: "How do I get a refund?",
    a: (
      <>
        Refunds for cancelled or unfulfilled orders are returned to your original payment method within 5–7 working
        days. See our <Link href="/terms#refunds">Refund Policy</Link> for the full terms.
      </>
    ),
  },
];

function AppAndFaq() {
  return (
    <section className="help" aria-label="App and frequently asked questions">
      <div className="tgn-container">
        <div className="help__grid">
          <div className="app-promo" data-reveal>
            <span className="eyebrow eyebrow--orange eyebrow--sm">Get the app</span>
            <h2 className="section-title app-promo__title">
              Your pickup pass, <span className="section-title__accent">always in your pocket.</span>
            </h2>
            <p className="app-promo__lead">
              Keep pickup passes offline, receive live “order packed” alerts and reserve limited event drops before
              doors open.
            </p>
            {/* TODO: real App Store / Google Play links and download QR once the app is listed. */}
            <div className="store-badges">
              <a className="store-badge" href="#" aria-label="Download on the App Store">
                <i className="fa-solid fa-mobile-screen-button store-badge__icon" aria-hidden="true" />
                <span>
                  <span className="store-badge__small">Download on the</span>
                  <span className="store-badge__big">App Store</span>
                </span>
              </a>
              <a className="store-badge" href="#" aria-label="Get it on Google Play">
                <i className="fa-solid fa-mobile-screen-button store-badge__icon" aria-hidden="true" />
                <span>
                  <span className="store-badge__small">Get it on</span>
                  <span className="store-badge__big">Google Play</span>
                </span>
              </a>
            </div>
            <div className="app-promo__visual">
              <div className="app-qr">
                <img src={appQr} width={600} height={600} alt="QR code to download the Tap Grab Now app" loading="lazy" />
                <p className="app-qr__title">Scan to download</p>
                <p className="app-qr__meta">iOS &amp; Android · Free</p>
              </div>
              <img className="app-promo__phone" src={appPhone} width={545} height={789} alt="" loading="lazy" />
            </div>
          </div>

          <div className="faq" id="faq" data-reveal>
            <img className="faq__shape" src={shapeRight} width={965} height={1024} alt="" loading="lazy" />
            <span className="eyebrow eyebrow--sm">Help centre</span>
            <h2 className="section-title faq__title">
              Got questions?
              <br />
              We’ve got answers
            </h2>
            <Accordion.Root className="accordion faq__accordion" type="single" collapsible defaultValue="faq-0">
              {FAQS.map((item, i) => (
                <Accordion.Item className="accordion-item faq__item" value={`faq-${i}`} key={item.q}>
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
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Page ---------- */

export default function HomePage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { data: events, isLoading: loadingEvents } = useQuery<Event[]>({ queryKey: ["/api/events"] });
  const { data: stalls, isLoading: loadingStalls } = useQuery<Stall[]>({ queryKey: ["/api/stalls"] });
  const { data: products, isLoading: loadingProducts } = useQuery<Product[]>({ queryKey: ["/api/products"] });

  const homeEvents = useMemo(() => pickEvents(events, 4), [events]);

  const { stallById, stallCounts } = useMemo(() => {
    const byId = new Map<number, Stall>();
    const counts = new Map<number, number>();
    for (const s of stalls ?? []) {
      if (!s.approved || s.archived) continue;
      byId.set(s.id, s);
      counts.set(s.eventId, (counts.get(s.eventId) ?? 0) + 1);
    }
    return { stallById: byId, stallCounts: counts };
  }, [stalls]);

  // Admin-featured products first, then in-stock before sold out, newest first.
  const trending = useMemo(
    () =>
      [...(products ?? [])]
        .sort(
          (a, b) =>
            Number(b.featured) - Number(a.featured) ||
            Number(b.stock > 0) - Number(a.stock > 0) ||
            b.id - a.id
        )
        .slice(0, 8),
    [products]
  );

  useHomeMotion(rootRef, !loadingEvents && !loadingStalls && !loadingProducts);

  const firstOpen = homeEvents.find((e) => isOpen(e, Date.now()));

  return (
    <div className="tgn" ref={rootRef}>
      <Hero events={homeEvents} />
      <EventsSection events={homeEvents} stallCounts={stallCounts} />
      <TrendingSection products={trending} stalls={stallById} />
      <HowItWorks demoHref={firstOpen ? `/event/${firstOpen.id}` : "/events"} />
      <Stats />
      <Testimonials />
      <AppAndFaq />
    </div>
  );
}
