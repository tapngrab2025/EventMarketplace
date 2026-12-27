import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CartItem, Event, Product, Stall } from "@shared/schema";
import { useCart } from "@/hooks/use-cart";

export type CartLine = CartItem & { product: Product };
export type CartGroup = { stall: Stall | undefined; event: Event | undefined; lines: CartLine[] };

export const MAX_LINE_QTY = 20;

/**
 * The cart joined with its products, grouped by stall so visitors know where to collect
 * each item. Items whose product is no longer on sale come back in `unavailable`.
 */
export function useCartLines() {
  const cart = useCart();
  const { data: products, isLoading: loadingProducts } = useQuery<Product[]>({ queryKey: ["/api/products"] });
  const { data: stalls, isLoading: loadingStalls } = useQuery<Stall[]>({ queryKey: ["/api/stalls"] });
  const { data: events, isLoading: loadingEvents } = useQuery<Event[]>({ queryKey: ["/api/events"] });

  const result = useMemo(() => {
    const productById = new Map((products ?? []).map((p) => [p.id, p]));
    const stallById = new Map((stalls ?? []).map((s) => [s.id, s]));
    const eventById = new Map((events ?? []).map((e) => [e.id, e]));
    const groups = new Map<number, CartGroup>();
    const unavailable: CartItem[] = [];
    const lines: CartLine[] = [];

    // The server returns rows in no fixed order; keep them in the order they were added.
    const items = [...(cart.cartItems ?? [])].sort((a, b) => a.id - b.id);
    for (const item of items) {
      const product = productById.get(item.productId);
      if (!product) {
        unavailable.push(item);
        continue;
      }
      const line = { ...item, product };
      lines.push(line);
      const stall = stallById.get(product.stallId);
      const group = groups.get(product.stallId) ?? {
        stall,
        event: stall ? eventById.get(stall.eventId) : undefined,
        lines: [],
      };
      group.lines.push(line);
      groups.set(product.stallId, group);
    }

    const subtotal = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
    const count = lines.reduce((sum, l) => sum + l.quantity, 0);
    return { groups: Array.from(groups.values()), lines, unavailable, subtotal, count };
  }, [cart.cartItems, products, stalls, events]);

  return {
    ...cart,
    ...result,
    isLoading: cart.isLoading || loadingProducts || loadingStalls || loadingEvents,
  };
}

/** Largest quantity a line may have: the stock, capped like the product page. */
export const lineMax = (line: CartLine) => Math.max(1, Math.min(MAX_LINE_QTY, line.product.stock));
