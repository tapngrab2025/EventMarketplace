import { useRef } from "react";
import { Link } from "wouter";
import { usePageMotion } from "@/components/public/usePageMotion";
import { formatRs, showFallback } from "@/components/public/event-utils";
import { lineMax, useCartLines, type CartLine } from "@/components/public/useCartLines";

function LineQuantity({ line, onChange, busy }: { line: CartLine; onChange: (n: number) => void; busy: boolean }) {
  const max = lineMax(line);
  return (
    <div className="qty" role="group" aria-label={`Quantity of ${line.product.name}`}>
      <button
        className="qty__btn"
        type="button"
        aria-label="Decrease quantity"
        disabled={busy || line.quantity <= 1}
        onClick={() => onChange(line.quantity - 1)}
      >
        <i className="fa-solid fa-minus" aria-hidden="true" />
      </button>
      <output className="qty__value">{line.quantity}</output>
      <button
        className="qty__btn"
        type="button"
        aria-label="Increase quantity"
        disabled={busy || line.quantity >= max}
        onClick={() => onChange(line.quantity + 1)}
      >
        <i className="fa-solid fa-plus" aria-hidden="true" />
      </button>
    </div>
  );
}

/** The cart, grouped by stall (tabgrabnow/cart.html). */
export default function CartPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { groups, unavailable, subtotal, isLoading, updateCartItem, removeFromCart } = useCartLines();
  const busy = updateCartItem.isPending || removeFromCart.isPending;
  const empty = !isLoading && groups.length === 0 && unavailable.length === 0;

  usePageMotion(rootRef, !isLoading);

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero page-hero--plain" aria-labelledby="page-title">
        <div className="tgn-container page-hero__content">
          <h1 className="page-hero__title" id="page-title" data-split>Your cart</h1>
          <p className="page-hero__lead" data-reveal>
            Items are grouped by stall, so you know where to collect each one.
          </p>
        </div>
      </section>

      <section className="shop" aria-label="Cart contents">
        <div className="tgn-container">
          {isLoading && <p className="listing__count" role="status">Loading your cart…</p>}

          {!isLoading && !empty && (
            <div className="shop__grid">
              <div>
                {groups.map(({ stall, event, lines }) => (
                  <section className="cart-group" key={stall?.id ?? lines[0].product.stallId}>
                    <h2 className="cart-group__title">
                      <i className="fa-solid fa-store" aria-hidden="true" /> {stall?.name ?? "Stall"}
                      {stall?.location ? ` · ${stall.location}` : ""}
                    </h2>
                    {event && (
                      <p className="cart-group__event">
                        Collect at <Link href={`/event/${event.id}`}>{event.name}</Link>
                      </p>
                    )}
                    <ul className="cart-group__list">
                      {lines.map((line) => (
                        <li className="cart-line" key={line.id}>
                          <img
                            className="cart-line__image"
                            src={line.product.imageUrl}
                            width={512}
                            height={492}
                            alt=""
                            onError={showFallback}
                          />
                          <div className="cart-line__info">
                            <Link className="cart-line__title" href={`/products/${line.product.id}`}>
                              {line.product.name}
                            </Link>
                            <span>{formatRs(line.product.price)} each</span>
                            {line.quantity > line.product.stock && (
                              <span className="tgn-line-warning">
                                Only {line.product.stock} left. Lower the quantity to check out.
                              </span>
                            )}
                            <button
                              className="cart-line__remove"
                              type="button"
                              aria-label={`Remove ${line.product.name}`}
                              disabled={busy}
                              onClick={() => removeFromCart.mutate(line.id)}
                            >
                              Remove
                            </button>
                          </div>
                          <LineQuantity
                            line={line}
                            busy={busy}
                            onChange={(quantity) => updateCartItem.mutate({ id: line.id, quantity })}
                          />
                          <strong className="cart-line__total">{formatRs(line.product.price * line.quantity)}</strong>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}

                {unavailable.length > 0 && (
                  <section className="cart-group">
                    <h2 className="cart-group__title">
                      <i className="fa-solid fa-circle-exclamation" aria-hidden="true" /> No longer available
                    </h2>
                    <p className="cart-group__event">These items were taken off sale and can’t be ordered.</p>
                    <ul className="cart-group__list">
                      {unavailable.map((item) => (
                        <li className="cart-line cart-line--unavailable" key={item.id}>
                          <div className="cart-line__info">
                            <span className="cart-line__title">Item #{item.productId}</span>
                            <button
                              className="cart-line__remove"
                              type="button"
                              disabled={busy}
                              onClick={() => removeFromCart.mutate(item.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>

              <aside className="summary" aria-labelledby="sum-title">
                <h2 className="summary__title" id="sum-title">Order summary</h2>
                <dl className="summary__rows">
                  <div><dt>Subtotal</dt><dd>{formatRs(subtotal)}</dd></div>
                  <div><dt>Event pickup</dt><dd>Free</dd></div>
                  <div className="summary__total"><dt>Total</dt><dd>{formatRs(subtotal)}</dd></div>
                </dl>
                {groups.length > 0 ? (
                  <Link className="btn-tgn btn-tgn--orange btn-tgn--block" href="/checkout">
                    Go to checkout <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
                  </Link>
                ) : null}
                <Link className="summary__link" href="/products">Continue shopping</Link>
              </aside>
            </div>
          )}

          {empty && (
            <div className="empty-state">
              <span className="feature-card__icon"><i className="fa-solid fa-cart-shopping" aria-hidden="true" /></span>
              <h2 className="empty-state__title">Your cart is empty</h2>
              <p>Find something good and it’ll be waiting for you at the counter.</p>
              <Link className="btn-tgn btn-tgn--orange" href="/products">Browse grabs</Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
