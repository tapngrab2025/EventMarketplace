import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import type { Event, Stall } from "@shared/schema";
import { ChipScroller } from "@/components/public/ChipScroller";
import { usePageMotion } from "@/components/public/usePageMotion";
import { EventCard } from "@/components/public/EventCard";
import { byOpenThenRecent, categoryLabel, isPublic } from "@/components/public/event-utils";

type SortKey = "" | "date" | "stalls" | "title";

type EventsListingProps = {
  /** Preset filters from the older /event/city/:city and /event/category/:category routes. */
  initialLocation?: string;
  initialCategory?: string;
};

/** Reads the filters from the address bar (?q=&location=&category=&sort=). */
function readParams() {
  const p = new URLSearchParams(window.location.search);
  return {
    // `searchTerm` is what the old /event-search page used.
    q: p.get("q") ?? p.get("searchTerm") ?? "",
    location: (p.get("location") ?? "").toLowerCase(),
    category: p.get("category") ?? "all",
    sort: (p.get("sort") ?? "") as SortKey,
  };
}

/**
 * All events, filtered on the page by search text, city and category
 * (tabgrabnow/events.html). Replaces /events, /event-search, /event/city/:city and
 * /event/category/:category.
 */
export default function EventsListing({ initialLocation, initialCategory }: EventsListingProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const initial = useMemo(readParams, []);
  const [q, setQ] = useState(initial.q);
  const [location, setLocationFilter] = useState((initialLocation ?? initial.location).toLowerCase());
  const [category, setCategory] = useState(initialCategory ?? initial.category);
  const [sort, setSort] = useState<SortKey>(initial.sort);
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: events, isLoading } = useQuery<Event[]>({ queryKey: ["/api/events"] });
  const { data: stalls } = useQuery<Stall[]>({ queryKey: ["/api/stalls"] });

  usePageMotion(rootRef, !isLoading);

  const visible = useMemo(() => (events ?? []).filter(isPublic), [events]);

  const stallCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const s of stalls ?? []) {
      if (s.approved && !s.archived) counts.set(s.eventId, (counts.get(s.eventId) ?? 0) + 1);
    }
    return counts;
  }, [stalls]);

  // City names as typed by organisers; matched case-insensitively.
  const cities = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const e of visible) {
      const city = e.city?.trim();
      if (city && !byKey.has(city.toLowerCase())) byKey.set(city.toLowerCase(), city);
    }
    return Array.from(byKey, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [visible]);

  // Categories in use, plus the one picked by an old link even when no event has it,
  // so the active filter always shows as a chip.
  const categories = useMemo(() => {
    const set = new Set<string>(visible.map((e) => e.eventCategory));
    if (category !== "all") set.add(category);
    return Array.from(set).sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b)));
  }, [visible, category]);

  const results = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = visible.filter((e) => {
      const text = `${e.name} ${e.location} ${e.city ?? ""}`.toLowerCase();
      return (
        (category === "all" || e.eventCategory === category) &&
        (!location || (e.city ?? "").trim().toLowerCase() === location) &&
        words.every((w) => text.includes(w))
      );
    });
    const compare: Record<SortKey, (a: Event, b: Event) => number> = {
      "": byOpenThenRecent,
      date: (a, b) => +new Date(a.startDate) - +new Date(b.startDate),
      stalls: (a, b) => (stallCounts.get(b.id) ?? 0) - (stallCounts.get(a.id) ?? 0) || byOpenThenRecent(a, b),
      title: (a, b) => a.name.localeCompare(b.name),
    };
    return list.sort(compare[sort] ?? byOpenThenRecent);
  }, [visible, q, location, category, sort, stallCounts]);

  // Keep the filters in the address bar so a search can be shared or bookmarked.
  useEffect(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (location) p.set("location", location);
    if (category !== "all") p.set("category", category);
    if (sort) p.set("sort", sort);
    const qs = p.toString();
    const url = `/events${qs ? `?${qs}` : ""}`;
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
  }, [q, location, category, sort]);

  const reset = () => {
    setQ("");
    setLocationFilter("");
    setCategory("all");
    searchRef.current?.focus();
  };

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero page-hero--plain" aria-labelledby="page-title">
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>Sri Lanka curated events</span>
          <h1 className="page-hero__title" id="page-title" data-split>
            Find your <span className="section-title__accent">next event</span>
          </h1>
          <p className="page-hero__lead" data-reveal>
            Book fairs, festivals, concerts and exhibitions. Pick an event, order from its stalls and collect when
            you get there.
          </p>
        </div>
      </section>

      <section className="listing" aria-label="All events">
        <div className="tgn-container">
          <div className="listing__bar">
            <div className="listing__search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <label className="visually-hidden" htmlFor="listing-q">Search events or venues</label>
              <input
                ref={searchRef}
                className="listing__input"
                id="listing-q"
                type="search"
                placeholder="Search events or venues"
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div>
              <label className="visually-hidden" htmlFor="listing-loc">Location</label>
              <select
                className="form-field__control"
                id="listing-loc"
                data-listing-location
                value={location}
                onChange={(e) => setLocationFilter(e.target.value)}
              >
                <option value="">All locations</option>
                {cities.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
                {/* A city from an old link that no current event uses still shows as selected. */}
                {location && !cities.some((c) => c.value === location) && (
                  <option value={location}>{location}</option>
                )}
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
                <option value="date">Date, soonest first</option>
                <option value="stalls">Most stalls</option>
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
                chips={[{ value: "all", label: "All" }, ...categories.map((c) => ({ value: c, label: categoryLabel(c) }))]}
              />
            ) : (
              <span />
            )}
            <p className="listing__count" role="status">
              {isLoading ? "Loading events…" : `${results.length} ${results.length === 1 ? "result" : "results"}`}
            </p>
          </div>

          {results.length > 0 && (
            <div className="listing__grid listing__grid--events">
              {results.map((event) => (
                <EventCard key={event.id} event={event} stalls={stallCounts.get(event.id) ?? 0} />
              ))}
            </div>
          )}

          {!isLoading && results.length === 0 && (
            <div className="empty-state">
              <h2 className="empty-state__title">Nothing matches yet</h2>
              <p>Try another category or location, or clear your filters to see every event.</p>
              <button className="btn-tgn btn-tgn--navy" type="button" onClick={reset}>Clear filters</button>
            </div>
          )}
        </div>
      </section>

      <section className="cta-band" aria-labelledby="cta-title">
        <div className="tgn-container">
          <div className="cta-band__card" data-reveal>
            <div>
              <h2 className="cta-band__title" id="cta-title">Running an event?</h2>
              <p className="cta-band__text">Put every stall online and give visitors an easier day.</p>
            </div>
            <div className="cta-band__actions">
              <Link className="btn-tgn btn-tgn--orange" href="/contact?topic=event">
                List your event <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
