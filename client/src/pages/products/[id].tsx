import { useRef, useState } from "react";
import { Link, useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Event, Product, Stall } from "@shared/schema";
import { useCart } from "@/hooks/use-cart";
import { useProductFeedback } from "@/hooks/use-product-feedback";
import { ProductFeedbackForm } from "@/components/product/product-feedback-form";
import { ProductFeedbackList } from "@/components/product/product-feedback-list";
import { ProductCard } from "@/components/public/ProductCard";
import { usePageMotion } from "@/components/public/usePageMotion";
import { FaqAccordion } from "@/components/public/FaqAccordion";
import {
  formatDateRange,
  formatRs,
  isLive,
  isOpen,
  productCategoryLabel,
  showFallback,
} from "@/components/public/event-utils";
import { NotFoundContent } from "../not-found";

/** What GET /api/product/:id returns: the product with its stall and event. */
type ProductDetailsData = Product & {
  stall: Pick<Stall, "id" | "name" | "location" | "eventId" | "approved" | "archived"> | null;
  event:
    | (Pick<Event, "id" | "name" | "startDate" | "endDate" | "location" | "approved" | "archived"> & {
        city: string | null;
      })
    | null;
};

const MAX_QTY = 20;

const FAQS = [
  {
    q: "How will I know it’s ready?",
    a: <>You’ll get an alert when the stall has packed your order. Open your pickup pass at the counter to collect it.</>,
  },
  {
    q: "Can someone else collect for me?",
    a: <>Yes. Share your pickup pass with them. Anyone with the pass can collect, so only send it to someone you trust.</>,
  },
  {
    q: "Can I cancel?",
    a: (
      <>
        Yes, until the stall packs your order. <Link href="/contact?topic=order">Contact us</Link> with your order
        number and we’ll cancel it for a full refund.{" "}
        <Link href="/terms#refunds">Read the refund policy</Link>.
      </>
    ),
  },
];

function eventStatus(event: NonNullable<ProductDetailsData["event"]>) {
  const asEvent = event as unknown as Event;
  const dates = formatDateRange(event.startDate, event.endDate);
  if (isLive(asEvent)) return `On now, until ${formatDateRange(event.endDate, event.endDate)}`;
  if (isOpen(asEvent)) return dates;
  return `Ended · ${dates}`;
}

function Quantity({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.min(max, Math.max(1, Number.isFinite(n) ? Math.round(n) : 1));
  return (
    <div className="qty" role="group" aria-label="Quantity">
      <button
        className="qty__btn"
        type="button"
        aria-label="Decrease quantity"
        disabled={value <= 1}
        onClick={() => onChange(clamp(value - 1))}
      >
        <i className="fa-solid fa-minus" aria-hidden="true" />
      </button>
      <input
        className="qty__input"
        type="number"
        min={1}
        max={max}
        inputMode="numeric"
        aria-label="Quantity"
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
      />
      <button
        className="qty__btn"
        type="button"
        aria-label="Increase quantity"
        disabled={value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        <i className="fa-solid fa-plus" aria-hidden="true" />
      </button>
    </div>
  );
}

function Feedback({ productId }: { productId: number }) {
  const { feedbackEnabled, userFeedback, canProvideFeedback, isLoading } = useProductFeedback(productId);
  if (!feedbackEnabled) return null;
  return (
    <section className="section section--tight" aria-labelledby="reviews-title">
      <div className="tgn-container narrow">
        <div className="section-head section-head--center">
          <span className="eyebrow" data-reveal>From other visitors</span>
          <h2 className="section-title section-head__title" id="reviews-title">Reviews</h2>
        </div>
        {/* The feedback form and list are shared with the dashboards and keep their own styling. */}
        <div className="tgn-feedback">
          {isLoading ? (
            <p className="listing__count" role="status">Loading reviews…</p>
          ) : (
            <>
              {canProvideFeedback && (
                <div className="tgn-feedback__block">
                  <h3 className="tgn-feedback__title">Share your experience</h3>
                  <ProductFeedbackForm productId={productId} onSuccess={() => undefined} />
                </div>
              )}
              {userFeedback && (
                <div className="tgn-feedback__block">
                  <h3 className="tgn-feedback__title">Your review</h3>
                  <p>{userFeedback.comment}</p>
                </div>
              )}
              <ProductFeedbackList productId={productId} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default function ProductDetails() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [, params] = useRoute("/products/:id");
  const id = Number(params?.id);
  const valid = Number.isInteger(id) && id > 0;
  const { addToCart } = useCart();
  const [qty, setQty] = useState(1);

  const { data: product, isLoading, isError } = useQuery<ProductDetailsData>({
    queryKey: [`/api/product/${id}`],
    enabled: valid,
  });
  const { data: related } = useQuery<Product[]>({
    queryKey: [`/api/product/${id}/relative`],
    enabled: valid,
  });

  usePageMotion(rootRef, !isLoading && !!product);

  if (valid && isLoading) {
    return (
      <div className="tgn">
        <section className="detail">
          <div className="tgn-container">
            <p className="listing__count" role="status">Loading…</p>
          </div>
        </section>
      </div>
    );
  }

  const hidden =
    !product ||
    !product.approved ||
    product.archived ||
    !product.stall ||
    !product.stall.approved ||
    product.stall.archived ||
    !product.event ||
    !product.event.approved ||
    product.event.archived;
  if (!valid || isError || hidden) return (
      <NotFoundContent
        title="We couldn’t find that product"
        lead="It may have been removed or is no longer on sale. There’s plenty more to grab."
        actions={
          <>
            <Link className="btn-tgn btn-tgn--orange" href="/products">Browse grabs</Link>
            <Link className="btn-tgn btn-tgn--outline" href="/events">Browse events</Link>
          </>
        }
      />
    );

  // `hidden` above has ruled out a missing product, stall or event.
  const stall = product!.stall!;
  const event = product!.event!;
  const soldOut = product.stock <= 0;
  const max = Math.max(1, Math.min(MAX_QTY, product.stock));
  const badge = soldOut
    ? { text: "Sold out", tone: "dark" }
    : product.stock <= 5
      ? { text: `Only ${product.stock} left`, tone: "orange" }
      : null;
  const ended = !isOpen(event as unknown as Event);
  const where = [event.location, event.city].filter(Boolean).join(", ");
  const others = (related ?? []).filter((p) => p.id !== product.id && p.approved && !p.archived).slice(0, 4);

  return (
    <div className="tgn" ref={rootRef}>
      <section className="detail" aria-labelledby="page-title">
        <div className="tgn-container">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <ol className="breadcrumbs__list">
              <li><Link href="/">Home</Link></li>
              <li><Link href="/products">Grabs</Link></li>
              <li aria-current="page">{product.name}</li>
            </ol>
          </nav>

          <div className="product-detail">
            <div className="product-detail__media">
              {badge && <span className={`media-badge media-badge--top media-badge--${badge.tone}`}>{badge.text}</span>}
              <img src={product.imageUrl} width={512} height={492} alt="" onError={showFallback} />
            </div>
            <div>
              <p className="product-card__stall">
                {stall.name}
                {stall.location ? ` · ${stall.location}` : ""}
              </p>
              <h1 className="product-detail__title" id="page-title">{product.name}</h1>
              <p className="product-detail__price">{formatRs(product.price)}</p>
              <p className="product-detail__text">{product.description}</p>
              <ul className="check-list">
                <li><i className="fa-solid fa-check" aria-hidden="true" /> {productCategoryLabel(product.category)}</li>
                <li>
                  <i className="fa-solid fa-check" aria-hidden="true" />{" "}
                  {soldOut ? "Out of stock" : `${product.stock} in stock`}
                </li>
                <li><i className="fa-solid fa-check" aria-hidden="true" /> Collect at the stall with your pickup pass</li>
              </ul>

              {ended && (
                <p className="tgn-notice" role="note">
                  <i className="fa-solid fa-circle-info" aria-hidden="true" /> This event has ended. Check with the
                  stall before ordering for collection.
                </p>
              )}

              <div className="product-detail__buy">
                <Quantity value={Math.min(qty, max)} max={max} onChange={setQty} />
                <button
                  className="btn-tgn btn-tgn--orange product-detail__add"
                  type="button"
                  disabled={soldOut || addToCart.isPending}
                  onClick={() => addToCart.mutate({ productId: product.id, quantity: Math.min(qty, max) })}
                >
                  <i className="fa-solid fa-cart-plus" aria-hidden="true" />{" "}
                  <span>{soldOut ? "Sold out" : addToCart.isPending ? "Adding…" : "Add to cart"}</span>
                </button>
              </div>

              <div className="pickup-box">
                <span className="feature-card__icon"><i className="fa-solid fa-qrcode" aria-hidden="true" /></span>
                <div>
                  <h2 className="pickup-box__title">Collect at the event</h2>
                  <p>
                    <Link href={`/event/${event.id}`}>{event.name}</Link>
                    <br />
                    <span>{[where, eventStatus(event)].filter(Boolean).join(" · ")}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--tight" aria-labelledby="pd-title">
        <div className="tgn-container narrow">
          <div className="section-head section-head--center">
            <span className="eyebrow" data-reveal>Good to know</span>
            <h2 className="section-title section-head__title" id="pd-title" data-split>Pickup and refunds</h2>
          </div>
          <FaqAccordion items={FAQS} />
        </div>
      </section>

      <Feedback productId={product.id} />

      {others.length > 0 && (
        <section className="section section--sky section--last" aria-labelledby="rel-title">
          <div className="tgn-container">
            <div className="section-head">
              <span className="eyebrow eyebrow--orange" data-reveal>From the same stall</span>
              <h2 className="section-title section-head__title" id="rel-title" data-split>More to grab</h2>
            </div>
            <div className="listing__grid listing__grid--products">
              {others.map((p) => (
                <ProductCard key={p.id} product={p} stall={stall} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
