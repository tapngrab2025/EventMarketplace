/**
 * What a stall's pickup QR code holds. Vendors scan this at the counter, so the account
 * page and the thank-you page must build it the same way.
 */
export function pickupQrValue(
  orderId: number | string | undefined,
  stallId: number | string,
  items: { productId: number | string; quantity: number }[],
) {
  return JSON.stringify({
    type: "stall_order",
    orderId,
    stallId,
    items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
  });
}
