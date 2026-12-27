import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import type { Event, Product, Stall } from "@shared/schema";
import { ChipScroller } from "@/components/public/ChipScroller";
import { ProductCard } from "@/components/public/ProductCard";
import { usePageMotion } from "@/components/public/usePageMotion";
import { byOpenThenRecent, isOpen, isPublic, productCategoryLabel } from "@/components/public/event-utils";

type SortKey = "" | "price-asc" | "price-desc" | "title";

const PAGE_SIZE = 24;

/** Reads the filters from the address bar (?q=&event=&category=&sort=). */
function readParams() {
  const p = new URLSearchParams(window.location.search);
  return {
    // `location` is what the old /search page used for its search box.
    q: p.get("q") ?? p.get("searchTerm") ?? p.get("location") ?? "",
    event: p.get("event") ?? "",
    category: p.get("category") ?? "all",
    sort: (p.get("sort") ?? "") as SortKey,
  };
}

type Row = { product: Product; stall: Stall; event: Event };

/**
 * All products ("Grabs"), filtered on the page by search text, event and category
 * (tabgrabnow/products.html). Replaces /products and /search.
 */
export default function ProductsListing() {
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const initial = useMemo(readParams, []);
  const [q, setQ] = useState(initial.q);
  const [eventId, setEventId] = useState(initial.event);
  const [category, setCategory] = useState(initial.category);
  const [sort, setSort] = useState<SortKey>(initial.sort);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const { data: products, isLoading: loadingProducts } = useQuery<Product[]>({ queryKey: ["/api/products"] });
  const { data: stalls, isLoading: loadingStalls } = useQuery<Stall[]>({ queryKey: ["/api/stalls"] });
  const { data: events, isLoading: loadingEvents } = useQuery<Event[]>({ queryKey: ["/api/events"] });
  const isLoading = loadingProducts || loadingStalls || loadingEvents;

  usePageMotion(rootRef, !isLoading);

  // Only products whose stall and event are public too.
  const rows = useMemo<Row[]>(() => {
    const stallById = new Map((stalls ?? []).filter((s) => s.approved && !s.archived).map((s) => [s.id, s]));
    const eventById = new Map((events ?? []).filter(isPublic).map((e) => [e.id, e]));
    const out: Row[] = [];
    for (const product of products ?? []) {
      if (!product.approved || product.archived) continue;
      const stall = stallById.get(product.stallId);
      const event = stall && eventById.get(stall.eventId);
      if (stall && event) out.push({ product, stall, event });
    }
    return out;
  }, [products, stalls, events]);

  const eventOptions = useMemo(() => {
    const seen = new Map<number, Event>();
    for (const r of rows) seen.set(r.event.id, r.event);
    return Array.from(seen.values()).sort(byOpenThenRecent);
  }, [rows]);

  const categories = useMemo(() => {
    const set = new Set<string>(rows.map((r) => r.product.category));
    if (category !== "all") set.add(category);
    return Array.from(set).sort((a, b) => productCategoryLabel(a).localeCompare(productCategoryLabel(b)));
  }, [rows, category]);

  const results = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = rows.filter(({ product, stall, event }) => {
      const text = `${product.name} ${stall.name} ${event.name}`.toLowerCase();
      return (
        (category === "all" || product.category === category) &&
        (!eventId || String(event.id) === eventId) &&
        words.every((w) => text.includes(w))
      );
    });
    const now = Date.now();
    // Featured: admin-featured first, then products at open events, in stock, newest.
    const featured = (a: Row, b: Row) =>
      Number(b.product.featured) - Number(a.product.featured) ||
      Number(isOpen(b.event, now)) - Number(isOpen(a.event, now)) ||
      Number(b.product.stock > 0) - Number(a.product.stock > 0) ||
      b.product.id - a.product.id;
    const compare: Record<SortKey, (a: Row, b: Row) => number> = {
      "": featured,
      "price-asc": (a, b) => a.product.price - b.product.price,
      "price-desc": (a, b) => b.product.price - a.product.price,
      title: (a, b) => a.product.name.localeCompare(b.product.name),
    };
    return list.sort(compare[sort] ?? featured);
  }, [rows, q, eventId, category, sort]);

  // A new filter starts from the first page again.
  useEffect(() => setLimit(PAGE_SIZE), [q, eventId, category, sort]);

  // Keep the filters in the address bar so a search can be shared or bookmarked.
  useEffect(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (eventId) p.set("event", eventId);
    if (category !== "all") p.set("category", category);
    if (sort) p.set("sort", sort);
    const qs = p.toString();
    const url = `/products${qs ? `?${qs}` : ""}`;
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
  }, [q, eventId, category, sort]);

  const reset = () => {
    setQ("");
    setEventId("");
    setCategory("all");
    searchRef.current?.focus();
  };

  const shown = results.slice(0, limit);

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero page-hero--plain" aria-labelledby="page-title">
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>Grabs</span>
          <h1 className="page-hero__title" id="page-title" data-split>
            Good finds, <span className="section-title__accent">ready to grab</span>
          </h1>
          <p className="page-hero__lead" data-reveal>
            Order from stalls at live and upcoming events. Pay online in LKR and collect at the counter.
          </p>
        </div>
      </section>

      <section className="listing" aria-label="All products">
        <div className="tgn-container">
          <div className="listing__bar">
            <div className="listing__search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <label className="visually-hidden" htmlFor="listing-q">Search products, stalls or events</label>
              <input
                ref={searchRef}
                className="listing__input"
                id="listing-q"
                type="search"
                placeholder="Search products, stalls or events"
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div>
              <label className="visually-hidden" htmlFor="listing-event">Event</label>
              {/* data-listing-location gives the bar the design's three-column layout */}
              <select
                className="form-field__control"
                id="listing-event"
                data-listing-location
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
              >
                <option value="">All events</option>
                {eventOptions.map((e) => (
                  <option key={e.id} value={String(e.id)}>{e.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="visually-hidden" htmlFor="listing-sort">Sort by</label>
              <select
                className="form-field__control"
                id="listing-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
              >
                <option value="">Featured</option>
                <option value="price-asc">Price, low to high</option>
                <option value="price-desc">Price, high to low</option>
                <option value="title">Name, A to Z</option>
              </select>
            </div>
          </div>

          <div className="listing__meta">
            {categories.length > 1 || category !== "all" ? (
              <ChipScroller
                label="Filter by category"
                value={category}
                onChange={setCategory}
                chips={[
                  { value: "all", label: "All" },
                  ...categories.map((c) => ({ value: c, label: productCategoryLabel(c) })),
                ]}
              />
            ) : (
              <span />
            )}
            <p className="listing__count" role="status">
              {isLoading ? "Loading grabs…" : `${results.length} ${results.length === 1 ? "result" : "results"}`}
            </p>
          </div>

          {shown.length > 0 && (
            <div className="listing__grid listing__grid--products">
              {shown.map(({ product, stall }) => (
                <ProductCard key={product.id} product={product} stall={stall} headingLevel={2} />
              ))}
            </div>
          )}

          {results.length > limit && (
            <div className="tgn-more">
              <button className="btn-tgn btn-tgn--outline" type="button" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
                Show more grabs <span className="tgn-more__count">({results.length - limit} more)</span>
              </button>
            </div>
          )}

          {!isLoading && results.length === 0 && (
            <div className="empty-state">
              <h2 className="empty-state__title">Nothing matches yet</h2>
              <p>Try another category or event, or clear your filters to see every grab.</p>
              <button className="btn-tgn btn-tgn--navy" type="button" onClick={reset}>Clear filters</button>
            </div>
          )}
        </div>
      </section>

      <section className="cta-band" aria-labelledby="cta-title">
        <div className="tgn-container">
          <div className="cta-band__card" data-reveal>
            <div>
              <h2 className="cta-band__title" id="cta-title">Want to sell here?</h2>
              <p className="cta-band__text">Open your stall online and reach visitors before they arrive.</p>
            </div>
            <div className="cta-band__actions">
              <Link className="btn-tgn btn-tgn--orange" href="/vendors">
                Become a vendor <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
