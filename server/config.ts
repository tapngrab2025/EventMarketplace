// PAYHERE_SANDBOX="true" | "false" picks the PayHere environment explicitly.
// Without it, fall back to NODE_ENV. Trim it because the Windows `set NODE_ENV=production && ...`
// in package.json leaves a trailing space ("production ").
const payhereSandbox = process.env.PAYHERE_SANDBOX
  ? process.env.PAYHERE_SANDBOX.trim().toLowerCase() === "true"
  : process.env.NODE_ENV?.trim() !== "production";

export const config = {
  // ... other config
  payhere: {
    merchantId: process.env.PAYHERE_MERCHANT_ID || "",
    merchantSecret: process.env.PAYHERE_MERCHANT_SECRET || "",
    sandbox: payhereSandbox,
    checkoutUrl: payhereSandbox
      ? "https://sandbox.payhere.lk/pay/checkout"
      : "https://www.payhere.lk/pay/checkout",
    // Unpaid PayHere orders older than this release their stock and go back to the cart.
    pendingOrderTtlMinutes: Number(process.env.PAYHERE_PENDING_TTL_MINUTES) || 60,
  },
  baseUrl: process.env.BASE_URL || "http://localhost:3000"
};
