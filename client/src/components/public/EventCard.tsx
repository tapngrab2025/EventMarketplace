import { Link } from "wouter";
import type { Event } from "@shared/schema";
import { formatDateRange, isLive, isOpen, showFallback } from "@/components/public/event-utils";

const DAY = 24 * 60 * 60 * 1000;

/** The badge over the image: live, starting soon, the dates, or ended. */
export function dateBadge(event: Event) {
  const now = Date.now();
  if (isLive(event, now)) return { text: "Live now", tone: "live" };
  if (!isOpen(event, now)) return { text: `Ended · ${formatDateRange(event.startDate, event.endDate)}`, tone: "dark" };
  const days = Math.ceil((+new Date(event.startDate) - now) / DAY);
  if (days <= 1) return { text: "Starts tomorrow", tone: "light" };
  if (days <= 7) return { text: `Starts in ${days} days`, tone: "light" };
  return { text: formatDateRange(event.startDate, event.endDate), tone: "light" };
}

export function EventCard({
  event,
  stalls,
  headingLevel = 2,
}: {
  event: Event;
  stalls: number;
  headingLevel?: 2 | 3;
}) {
  const HeadingTag = headingLevel === 2 ? "h2" : "h3";
  const badge = dateBadge(event);
  // Wide cover photos fill the card; portrait posters get the design's poster crop.
  const poster = !event.coverImageUrl;
  return (
    <article className="event-card">
      <div className={`event-card__media${poster ? " event-card__media--poster" : ""}`}>
        <span className={`media-badge media-badge--top media-badge--${badge.tone}`}>{badge.text}</span>
        {stalls > 0 && (
          <span className="media-badge media-badge--bottom media-badge--dark">
            {stalls} {stalls === 1 ? "stall" : "stalls"}
          </span>
        )}
        <img
          src={event.coverImageUrl || event.imageUrl}
          width={poster ? 680 : 692}
          height={poster ? 814 : 340}
          alt=""
          loading="lazy"
          onError={showFallback}
        />
      </div>
      <div className="event-card__body">
        {event.city && <span className="event-card__region">{event.city}</span>}
        <HeadingTag className="event-card__title">
          <Link className="event-card__link" href={`/event/${event.id}`}>{event.name}</Link>
        </HeadingTag>
        <span className="event-card__venue">
          <i className="fa-solid fa-location-dot" aria-hidden="true" /> {event.location}
        </span>
        <span className="event-card__cta" aria-hidden="true">View event</span>
      </div>
    </article>
  );
}
