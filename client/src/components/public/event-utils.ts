import type { SyntheticEvent } from "react";
import type { Event } from "@shared/schema";
import posterFallback from "@/assets/tgn/home/poster-coming-soon.webp";

export { posterFallback };

export const CATEGORY_LABELS: Record<Event["eventCategory"], string> = {
  "book-fair": "Book fairs",
  "job-fair": "Job fairs",
  movie: "Movies",
  "charity-event": "Charity events",
  "art-exhibition": "Art exhibitions",
  concert: "Concerts",
  festival: "Festivals",
  conference: "Conferences",
  exhibition: "Exhibitions",
  other: "Other",
};

export const categoryLabel = (c: string) => CATEGORY_LABELS[c as Event["eventCategory"]] ?? c;

/** Not over yet (running now or upcoming). */
export const isOpen = (e: Event, now = Date.now()) => +new Date(e.endDate) >= now;

/** Running right now. */
export const isLive = (e: Event, now = Date.now()) => +new Date(e.startDate) <= now && isOpen(e, now);

/** Approved, not archived: what visitors may see. */
export const isPublic = (e: Event) => e.approved && !e.archived;

/** "14 – 17 Nov", "28 Nov – 2 Dec", with the year only when it is not this year. */
export function formatDateRange(startIso: Date | string, endIso: Date | string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const day = (d: Date) => d.getDate();
  const month = (d: Date) => d.toLocaleString("en-GB", { month: "short" });
  const year = end.getFullYear() !== new Date().getFullYear() ? ` ${end.getFullYear()}` : "";
  if (start.toDateString() === end.toDateString()) return `${day(start)} ${month(start)}${year}`;
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${day(start)} – ${day(end)} ${month(end)}${year}`;
  }
  return `${day(start)} ${month(start)} – ${day(end)} ${month(end)}${year}`;
}

/** Open events soonest first, then ended ones, most recent first. */
export function byOpenThenRecent(a: Event, b: Event) {
  const now = Date.now();
  const ao = isOpen(a, now);
  const bo = isOpen(b, now);
  if (ao !== bo) return ao ? -1 : 1;
  return ao
    ? +new Date(a.startDate) - +new Date(b.startDate)
    : +new Date(b.endDate) - +new Date(a.endDate);
}

/** Prices are stored in cents and shown in rupees. */
export function formatRs(cents: number) {
  const rupees = cents / 100;
  return `Rs. ${rupees.toLocaleString("en-LK", {
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Swap a broken image for the "coming soon" poster. */
export const showFallback = (e: SyntheticEvent<HTMLImageElement>) => {
  if (!e.currentTarget.src.endsWith(posterFallback)) e.currentTarget.src = posterFallback;
};

export const PRODUCT_CATEGORY_LABELS: Record<string, string> = {
  book: "Books",
  kids_book: "Children’s books",
  educational: "Educational",
  comic: "Comics",
  magazine: "Magazines",
  stationery: "Stationery",
  art_craft: "Art and craft",
  souvenir: "Souvenirs",
  giveaway: "Giveaways",
  promotional: "Promotional",
};

export const productCategoryLabel = (c: string) => PRODUCT_CATEGORY_LABELS[c] ?? c;
