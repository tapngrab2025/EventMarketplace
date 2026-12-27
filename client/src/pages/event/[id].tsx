import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useRoute } from "wouter";
import type { Coupon, Event, Product, Stall } from "@shared/schema";
import { ChipScroller } from "@/components/public/ChipScroller";
import { EventCard } from "@/components/public/EventCard";
import { ProductCard } from "@/components/public/ProductCard";
import { usePageMotion } from "@/components/public/usePageMotion";
import {
  byOpenThenRecent,
  formatDateRange,
  isLive,
  isOpen,
  isPublic,
  showFallback,
} from "@/components/public/event-utils";
import { NotFoundContent } from "../not-found";

type StallWithProducts = Stall & { products?: Product[] };

/** Stalls and products visitors may see: approved, not archived. */
function publicStalls(stalls: StallWithProducts[] | undefined) {
  return (stalls ?? [])
    .filter((s) => s.approved && !s.archived)
    .map((s) => ({ ...s, products: (s.products ?? []).filter((p) => p.approved && !p.archived) }));
}

function heroBadge(event: Event) {
  const now = Date.now();
  if (isLive(event, now)) return { text: "Live now", tone: "live" };
  if (isOpen(event, now)) return { text: "Pre-orders open", tone: "live" };
  return { text: "Event ended", tone: "dark" };
}

function whenText(event: Event) {
  if (isLive(event)) return `On now, until ${formatDateRange(event.endDate, event.endDate)}`;
  return formatDateRange(event.startDate, event.endDate);
}

function Offers({ eventId }: { eventId: number }) {
  const { data: coupons } = useQuery<Coupon[]>({ queryKey: [`/api/events/${eventId}/coupons`] });
  if (!coupons?.length) return null;
  return (
    <div className="tgn-offers" aria-labelledby="offers-title">
      <h2 className="tgn-offers__title" id="offers-title">
        <i className="fa-solid fa-ticket" aria-hidden="true" /> Event offers
      </h2>
      <ul className="tgn-offers__list">
        {coupons.map((c) => (
          <li className="tgn-offers__item" key={c.id}>
            <code className="tgn-offers__code">{c.code}</code>
            <span className="tgn-offers__value">{c.discountPercentage}% off</span>
            {c.expiresAt && (
              <span className="tgn-offers__meta">
                until {new Date(c.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="tgn-offers__note">Enter the code at checkout.</p>
    </div>
  );
}

export default function EventDetailsPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const productsRef = useRef<HTMLElement>(null);
  const [, params] = useRoute("/event/:id");
  const id = Number(params?.id);
  const [stallFilter, setStallFilter] = useState("all");

  const { data: event, isLoading: loadingEvent, isError } = useQuery<Event>({
    queryKey: [`/api/events/${id}`],
    enabled: Number.isInteger(id),
  });
  const { data: rawStalls, isLoading: loadingStalls } = useQuery<StallWithProducts[]>({
    queryKey: [`/api/events/${id}/stalls`],
    enabled: Number.isInteger(id),
  });
  const { data: allEvents } = useQuery<Event[]>({ queryKey: ["/api/events"] });
  const { data: allStalls } = useQuery<Stall[]>({ queryKey: ["/api/stalls"] });

  const ready = !loadingEvent && !loadingStalls;
  usePageMotion(rootRef, ready && !!event);

  const stalls = useMemo(() => publicStalls(rawStalls), [rawStalls]);
  const stallsWithProducts = stalls.filter((s) => s.products.length > 0);
  const products = useMemo(
    () =>
      stalls
        .filter((s) => stallFilter === "all" || String(s.id) === stallFilter)
        .flatMap((s) => s.products.map((p) => ({ product: p, stall: s })))
        // In stock first, then as the vendor listed them.
        .sort((a, b) => Number(b.product.stock > 0) - Number(a.product.stock > 0)),
    [stalls, stallFilter]
  );
  const productCount = stalls.reduce((n, s) => n + s.products.length, 0);

  const related = useMemo(() => {
    if (!event) return [];
    const others = (allEvents ?? []).filter((e) => isPublic(e) && e.id !== event.id);
    // Same kind of event first, then open before ended.
    return others
      .sort((a, b) =>
        Number(b.eventCategory === event.eventCategory) - Number(a.eventCategory === event.eventCategory) ||
        byOpenThenRecent(a, b)
      )
      .slice(0, 3);
  }, [allEvents, event]);

  const stallCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const s of allStalls ?? []) {
      if (s.approved && !s.archived) counts.set(s.eventId, (counts.get(s.eventId) ?? 0) + 1);
    }
    return counts;
  }, [allStalls]);

  const showStall = (stallId: number) => {
    setStallFilter(String(stallId));
    productsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (!ready) {
    return (
      <div className="tgn">
        <section className="detail">
          <div className="tgn-container">
            <p className="listing__count" role="status">Loading event…</p>
          </div>
        </section>
      </div>
    );
  }

  if (isError || !event || !isPublic(event)) return (
      <NotFoundContent
        title="We couldn’t find that event"
        lead="It may have ended, moved or not be open yet. Have a look at what’s on instead."
      />
    );

  const badge = heroBadge(event);
  const where = [event.location, event.city].filter(Boolean).join(", ");

  return (
    <div className="tgn" ref={rootRef}>
      <section className="detail" aria-labelledby="page-title">
        <div className="tgn-container">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <ol className="breadcrumbs__list">
              <li><Link href="/">Home</Link></li>
              <li><Link href="/events">Events</Link></li>
              <li aria-current="page">{event.name}</li>
            </ol>
          </nav>

          <div className="event-hero">
            <div className="event-hero__body">
              <span className={`media-badge media-badge--static media-badge--${badge.tone}`}>{badge.text}</span>
              <h1 className="event-hero__title" id="page-title">{event.name}</h1>
              <p className="event-hero__text">{event.description}</p>
              <div className="event-hero__actions">
                <a className="btn-tgn btn-tgn--orange" href="#event-products">
                  Shop this event <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
                </a>
                <a className="btn-tgn btn-tgn--ghost-light" href="#event-plan">Plan your visit</a>
              </div>
            </div>
            <div className="event-hero__media">
              <img
                src={event.coverImageUrl || event.imageUrl}
                width={650}
                height={580}
                alt=""
                onError={showFallback}
              />
            </div>
          </div>

          <dl className="facts">
            <div className="facts__item">
              <span className="feature-card__icon"><i className="fa-solid fa-calendar-days" aria-hidden="true" /></span>
              <div><dt>When</dt><dd>{whenText(event)}</dd></div>
            </div>
            <div className="facts__item">
              <span className="feature-card__icon"><i className="fa-solid fa-location-dot" aria-hidden="true" /></span>
              <div><dt>Where</dt><dd>{where}</dd></div>
            </div>
            <div className="facts__item">
              <span className="feature-card__icon"><i className="fa-solid fa-store" aria-hidden="true" /></span>
              <div><dt>Stalls</dt><dd>{stalls.length} {stalls.length === 1 ? "stall" : "stalls"}</dd></div>
            </div>
            <div className="facts__item">
              <span className="feature-card__icon"><i className="fa-solid fa-bag-shopping" aria-hidden="true" /></span>
              <div><dt>Grabs</dt><dd>{productCount} {productCount === 1 ? "item" : "items"} to pre-order</dd></div>
            </div>
          </dl>

          <Offers eventId={event.id} />
        </div>
      </section>

      <section className="section section--tight" id="event-products" ref={productsRef} aria-labelledby="ep-title">
        <div className="tgn-container">
          <div className="section-head">
            <span className="eyebrow eyebrow--orange" data-reveal>Order ahead</span>
            <h2 className="section-title section-head__title" id="ep-title" data-split>From the stalls</h2>
          </div>

          {!isOpen(event) && productCount > 0 && (
            <p className="tgn-notice" role="note">
              <i className="fa-solid fa-circle-info" aria-hidden="true" /> This event has ended. Check with the stall
              before ordering for collection.
            </p>
          )}

          {stallsWithProducts.length > 1 && (
            <div className="listing__meta">
              <ChipScroller
                label="Filter by stall"
                value={stallFilter}
                onChange={setStallFilter}
                chips={[
                  { value: "all", label: "All stalls" },
                  ...stallsWithProducts.map((s) => ({ value: String(s.id), label: s.name })),
                ]}
              />
              <p className="listing__count" role="status">
                {products.length} {products.length === 1 ? "item" : "items"}
              </p>
            </div>
          )}

          {products.length > 0 ? (
            <div className="listing__grid listing__grid--products">
              {products.map(({ product, stall }) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  stall={{ name: stall.location ? `${stall.name} · ${stall.location}` : stall.name }}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <h3 className="empty-state__title">Stall menus open soon</h3>
              <p>Products for this event aren’t online yet. Join the drop list below and we’ll tell you when they are.</p>
              <Link className="btn-tgn btn-tgn--navy" href="/products">Browse all grabs</Link>
            </div>
          )}
        </div>
      </section>

      <section className="section section--sky" id="event-plan" aria-labelledby="plan-title">
        <div className="tgn-container split">
          <div>
            <div className="section-head">
              <span className="eyebrow" data-reveal>Inside the event</span>
              <h2 className="section-title section-head__title" id="plan-title" data-split>What you’ll find</h2>
            </div>
            {stalls.length > 0 ? (
              <ul className="zone-list">
                {stalls.map((s) => (
                  <li className="zone-list__item" key={s.id}>
                    <span>
                      {s.products.length > 0 ? (
                        <button className="tgn-zone-link" type="button" onClick={() => showStall(s.id)}>
                          {s.name}
                        </button>
                      ) : (
                        s.name
                      )}
                      {s.location && <span className="tgn-zone-meta">{s.location}</span>}
                    </span>
                    <strong>
                      {s.products.length} {s.products.length === 1 ? "item" : "items"}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Stalls for this event will be listed here once vendors sign up.</p>
            )}
          </div>
          <div>
            <div className="section-head">
              <span className="eyebrow" data-reveal>Plan your visit</span>
              <h2 className="section-title section-head__title" data-split>Before you go</h2>
            </div>
            <ul className="check-list" data-reveal>
              <li><i className="fa-solid fa-check" aria-hidden="true" /> Order and pay online before you travel</li>
              <li><i className="fa-solid fa-check" aria-hidden="true" /> Wait for the “order packed” alert</li>
              <li><i className="fa-solid fa-check" aria-hidden="true" /> Have your pickup pass open at the counter</li>
              <li><i className="fa-solid fa-check" aria-hidden="true" /> Check the venue’s entry rules and opening times</li>
            </ul>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="section" aria-labelledby="more-title">
          <div className="tgn-container">
            <div className="section-head">
              <span className="eyebrow" data-reveal>Keep exploring</span>
              <h2 className="section-title section-head__title" id="more-title" data-split>More events</h2>
            </div>
            <div className="listing__grid listing__grid--events">
              {related.map((e) => (
                <EventCard key={e.id} event={e} stalls={stallCounts.get(e.id) ?? 0} headingLevel={3} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
