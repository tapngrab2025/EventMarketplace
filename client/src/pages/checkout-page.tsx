import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useCoupon } from "@/hooks/use-coupon";
import { usePageMotion } from "@/components/public/usePageMotion";
import { formatRs } from "@/components/public/event-utils";
import { useCartLines } from "@/components/public/useCartLines";
import { apiErrorMessage, EMAIL_RE, Field, PHONE_RE } from "@/components/public/FormField";

type PaymentMethod = "payhere" | "cod";
type Fields = { fullName: string; phone: string; email: string; terms: boolean };
type FieldErrors = Partial<Record<keyof Fields, string>>;

function validate(f: Fields): FieldErrors {
  const e: FieldErrors = {};
  if (!f.fullName.trim()) e.fullName = "Please enter your full name.";
  if (!PHONE_RE.test(f.phone.trim())) e.phone = "Enter a valid mobile number, e.g. 077 123 4567.";
  if (!EMAIL_RE.test(f.email.trim())) e.email = "Enter a valid email address, e.g. name@example.com.";
  if (!f.terms) e.terms = "Please accept the terms to continue.";
  return e;
}

/** Sends the browser to PayHere with the fields the server signed. */
function submitToPayHere(checkoutUrl: string, fields: Record<string, unknown>) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = checkoutUrl;
  for (const [key, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = String(value);
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

/** Checkout (tabgrabnow/checkout.html): contact details, payment method, coupon and order summary. */
export default function CheckoutPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [, setLocation] = useLocation();
  const { user, isLoading: loadingUser } = useAuth();
  const { lines, unavailable, subtotal, isLoading: loadingCart } = useCartLines();
  const coupon = useCoupon();

  const [fields, setFields] = useState<Fields>({ fullName: "", phone: "", email: user?.email ?? "", terms: false });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [payment, setPayment] = useState<PaymentMethod>("payhere");
  const [status, setStatus] = useState("");

  // Fill the email in once, when the account has loaded.
  const prefilled = useRef(false);
  useEffect(() => {
    if (!user?.email || prefilled.current) return;
    prefilled.current = true;
    setFields((f) => (f.email ? f : { ...f, email: user.email }));
  }, [user?.email]);

  const discount = coupon.calculateDiscount(subtotal, lines);
  const total = subtotal - discount;
  const overStock = lines.filter((l) => l.quantity > l.product.stock);
  const isLoading = loadingUser || loadingCart;

  usePageMotion(rootRef, !isLoading);

  const placeOrder = useMutation({
    mutationFn: async () => {
      const body = {
        fullName: fields.fullName.trim(),
        email: fields.email.trim(),
        phone: fields.phone.trim(),
        paymentMethod: payment,
        total,
        discount,
        couponCode: coupon.appliedCoupon?.code,
        items: lines.map((l) => ({
          name: l.product.name,
          productId: l.productId,
          quantity: l.quantity,
          price: l.product.price,
        })),
      };
      if (payment === "cod") {
        const res = await apiRequest("POST", "/api/orders", body);
        return { order: await res.json() };
      }
      const res = await apiRequest("POST", "/api/orders/payhere", body);
      const { checkoutUrl, fields: payhere } = await res.json();
      return { checkoutUrl, payhere };
    },
    onSuccess: (data) => {
      if ("order" in data && data.order?.id) {
        queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
        queryClient.invalidateQueries({ queryKey: ["/api/products"] });
        setLocation(`/payment/thank-you/${data.order.id}`);
      } else if ("checkoutUrl" in data) {
        setStatus("Taking you to PayHere’s secure page…");
        submitToPayHere(data.checkoutUrl, data.payhere);
      }
    },
    onError: (error: Error) => setStatus(apiErrorMessage(error, "Could not place your order. Please try again.")),
  });

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: validate({ ...fields, [key]: value })[key] }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(fields);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      setStatus("Please fix the highlighted fields.");
      formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (overStock.length) {
      setStatus("Some items have more in your cart than the stall has left. Edit your cart first.");
      return;
    }
    setStatus("");
    placeOrder.mutate();
  };

  const hero = (
    <section className="page-hero page-hero--plain" aria-labelledby="page-title">
      <div className="tgn-container page-hero__content">
        <h1 className="page-hero__title" id="page-title" data-split>Checkout</h1>
        <p className="page-hero__lead" data-reveal>Tell us who’s collecting, choose how to pay and you’re done.</p>
      </div>
    </section>
  );

  let body: React.ReactNode;
  if (isLoading) {
    body = <p className="listing__count" role="status">Loading your order…</p>;
  } else if (lines.length === 0) {
    body = (
      <div className="empty-state">
        <h2 className="empty-state__title">There’s nothing to check out</h2>
        <p>Add something to your cart first.</p>
        <Link className="btn-tgn btn-tgn--orange" href="/products">Browse grabs</Link>
      </div>
    );
  } else if (!user) {
    // Orders belong to an account; the guest cart is merged in when they log in.
    body = (
      <div className="empty-state">
        <span className="feature-card__icon"><i className="fa-solid fa-user" aria-hidden="true" /></span>
        <h2 className="empty-state__title">Log in to check out</h2>
        <p>Your cart is saved. Log in or create an account and you’ll come straight back here.</p>
        <Link className="btn-tgn btn-tgn--orange" href="/login?next=/checkout">Log in or sign up</Link>
      </div>
    );
  } else {
    body = (
      <div className="shop__grid">
        <form className="checkout-form" noValidate ref={formRef} onSubmit={submit}>
          <fieldset className="form-card">
            <legend className="form-card__title">1. Who’s collecting?</legend>
            <div className="form-grid">
              <Field
                id="k-name"
                name="fullName"
                label="Full name"
                autoComplete="name"
                required
                value={fields.fullName}
                error={errors.fullName}
                onChange={(e) => set("fullName", e.target.value)}
              />
              <Field
                id="k-phone"
                name="phone"
                label="Mobile number"
                type="tel"
                autoComplete="tel"
                required
                hint="We’ll use this for your “order packed” alert."
                value={fields.phone}
                error={errors.phone}
                onChange={(e) => set("phone", e.target.value)}
              />
              <Field
                id="k-email"
                name="email"
                label="Email address"
                type="email"
                autoComplete="email"
                required
                full
                value={fields.email}
                error={errors.email}
                onChange={(e) => set("email", e.target.value)}
              />
            </div>
          </fieldset>

          <fieldset className="form-card">
            <legend className="form-card__title">2. How would you like to pay?</legend>
            <div className="pay-options">
              <label className="pay-option" htmlFor="pay-online">
                <input
                  className="pay-option__input"
                  type="radio"
                  name="payment"
                  id="pay-online"
                  value="payhere"
                  checked={payment === "payhere"}
                  onChange={() => setPayment("payhere")}
                />
                <span className="pay-option__icon"><i className="fa-solid fa-credit-card" aria-hidden="true" /></span>
                <span><strong>Pay online</strong><small>Card, Genie, FriMi and more through PayHere</small></span>
              </label>
              <label className="pay-option" htmlFor="pay-counter">
                <input
                  className="pay-option__input"
                  type="radio"
                  name="payment"
                  id="pay-counter"
                  value="cod"
                  checked={payment === "cod"}
                  onChange={() => setPayment("cod")}
                />
                <span className="pay-option__icon"><i className="fa-solid fa-money-bill-wave" aria-hidden="true" /></span>
                <span><strong>Pay at the counter</strong><small>Pay in cash when you collect</small></span>
              </label>
            </div>
            {payment === "payhere" && (
              <p className="form-field__hint">You’ll enter payment details on PayHere’s secure page, not here.</p>
            )}
          </fieldset>

          <div className="form-card">
            <div className="form-grid">
              <div className="form-field form-field--full">
                <label className="form-check-row" htmlFor="k-terms">
                  <input
                    className="form-check-row__input"
                    type="checkbox"
                    id="k-terms"
                    name="terms"
                    required
                    checked={fields.terms}
                    aria-invalid={!!errors.terms}
                    aria-describedby={errors.terms ? "k-terms-error" : undefined}
                    onChange={(e) => set("terms", e.target.checked)}
                  />{" "}
                  <span>
                    I agree to the <Link href="/terms">Terms &amp; Conditions</Link> and{" "}
                    <Link href="/terms#refunds">refund policy</Link>.
                  </span>
                </label>
                {errors.terms && <p className="form-field__error" id="k-terms-error">{errors.terms}</p>}
              </div>
              <div className="form-field form-field--full">
                <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={placeOrder.isPending}>
                  {placeOrder.isPending
                    ? "Placing your order…"
                    : payment === "payhere"
                      ? `Pay ${formatRs(total)}`
                      : "Place order"}
                </button>
                <p className="form-status" role="status">{status}</p>
              </div>
            </div>
          </div>
        </form>

        <aside className="summary" aria-labelledby="sum-title">
          <h2 className="summary__title" id="sum-title">Your order</h2>
          <ul className="summary__items">
            {lines.map((l) => (
              <li key={l.id}>
                <span>{l.quantity} × {l.product.name}</span>
                <strong>{formatRs(l.product.price * l.quantity)}</strong>
              </li>
            ))}
          </ul>

          <form
            className="tgn-coupon"
            onSubmit={(e) => {
              e.preventDefault();
              if (coupon.couponCode.trim())
                coupon.validateCoupon.mutate({ code: coupon.couponCode.trim(), productIds: lines.map((l) => l.productId) });
            }}
          >
            {coupon.appliedCoupon ? (
              <p className="tgn-coupon__applied">
                <span>
                  <i className="fa-solid fa-tag" aria-hidden="true" /> <strong>{coupon.appliedCoupon.code}</strong>{" "}
                  · {coupon.appliedCoupon.discountPercentage}% off
                  {coupon.applicableProductIds.length > 0 && coupon.applicableProductIds.length < lines.length
                    ? " on items from its event"
                    : ""}
                </span>
                <button className="summary__link" type="button" onClick={coupon.removeCoupon}>Remove</button>
              </p>
            ) : (
              <>
                <label className="visually-hidden" htmlFor="k-coupon">Coupon code</label>
                <input
                  className="form-field__control"
                  id="k-coupon"
                  placeholder="Coupon code"
                  autoComplete="off"
                  value={coupon.couponCode}
                  onChange={(e) => coupon.setCouponCode(e.target.value)}
                />
                <button
                  className="btn-tgn btn-tgn--outline"
                  type="submit"
                  disabled={!coupon.couponCode.trim() || coupon.validateCoupon.isPending}
                >
                  Apply
                </button>
              </>
            )}
          </form>

          <dl className="summary__rows">
            <div><dt>Subtotal</dt><dd>{formatRs(subtotal)}</dd></div>
            {discount > 0 && <div><dt>Discount</dt><dd>−{formatRs(discount)}</dd></div>}
            <div><dt>Event pickup</dt><dd>Free</dd></div>
            <div className="summary__total"><dt>Total</dt><dd>{formatRs(total)}</dd></div>
          </dl>
          {(overStock.length > 0 || unavailable.length > 0) && (
            <p className="tgn-notice" role="note">
              <i className="fa-solid fa-circle-info" aria-hidden="true" /> Some items in your cart need attention.
            </p>
          )}
          <Link className="summary__link" href="/cart">Edit cart</Link>
        </aside>
      </div>
    );
  }

  return (
    <div className="tgn" ref={rootRef}>
      {hero}
      <section className="shop" aria-label="Checkout">
        <div className="tgn-container">{body}</div>
      </section>
    </div>
  );
}
