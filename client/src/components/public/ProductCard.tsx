import { useState } from "react";
import { Link } from "wouter";
import type { Product, Stall } from "@shared/schema";
import { useCart } from "@/hooks/use-cart";
import { formatRs, showFallback } from "@/components/public/event-utils";

/** Product tile from the design: stock badge, stall, name, price in rupees and Add to cart. */
export function ProductCard({
  product,
  stall,
  headingLevel = 3,
}: {
  product: Product;
  stall?: Pick<Stall, "name">;
  headingLevel?: 2 | 3;
}) {
  const HeadingTag = headingLevel === 2 ? "h2" : "h3";
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);
  const soldOut = product.stock <= 0;
  const badge = soldOut
    ? { text: "Sold out", tone: "dark" }
    : product.stock <= 5
      ? { text: `Only ${product.stock} left`, tone: "orange" }
      : null;

  return (
    <article className="product-card">
      <div className="product-card__media">
        {badge && <span className={`media-badge media-badge--top media-badge--${badge.tone}`}>{badge.text}</span>}
        <img src={product.imageUrl} width={512} height={492} alt="" loading="lazy" onError={showFallback} />
      </div>
      <div className="product-card__body">
        {stall && <span className="product-card__stall">{stall.name}</span>}
        <HeadingTag className="product-card__title">
          <Link className="product-card__link" href={`/products/${product.id}`}>{product.name}</Link>
        </HeadingTag>
        <div className="product-card__foot">
          <span className="product-card__price">{formatRs(product.price)}</span>
          <button
            className="btn-tgn btn-tgn--navy btn-tgn--sm product-card__add"
            type="button"
            aria-label={`Add ${product.name} to cart`}
            disabled={soldOut || adding}
            onClick={() => {
              setAdding(true);
              addToCart.mutate({ productId: product.id, quantity: 1 }, { onSettled: () => setAdding(false) });
            }}
          >
            <i className="fa-solid fa-cart-plus" aria-hidden="true" /> <span>{adding ? "Adding" : "Add"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
