import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as Tabs from "@radix-ui/react-tabs";
import { QRCodeSVG } from "qrcode.react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { pickupQrValue } from "@/lib/pickup-qr";
import { usePageMotion } from "@/components/public/usePageMotion";
import { formatDateRange, formatRs } from "@/components/public/event-utils";
import { apiErrorMessage, EMAIL_RE, Field, PHONE_RE } from "@/components/public/FormField";

/** One stall's part of an order, from GET /api/user/orders/details. */
type StallPart = {
  stall: { id: number | null; name: string | null; location: string | null };
  event: { id: number; name: string; location: string; city: string | null; startDate: string; endDate: string } | null;
  pickupStatus: "pending" | "ready" | "delivered" | null;
  items: { id: number; productId: number | null; name: string | null; imageUrl: string | null; quantity: number; price: number }[];
};
type AccountOrder = {
  id: number;
  total: number;
  status: string;
  paymentMethod: string;
  createdAt: string | null;
  stalls: StallPart[];
};

type Tab = "orders" | "passes" | "profile";
const TABS: { value: Tab; label: string; icon: string }[] = [
  { value: "orders", label: "Orders", icon: "fa-bag-shopping" },
  { value: "passes", label: "Pickup passes", icon: "fa-qrcode" },
  { value: "profile", label: "Profile", icon: "fa-user" },
];

const DASHBOARDS: Record<string, string> = { admin: "/admin", vendor: "/vendor", organizer: "/organizer" };

const isCancelled = (o: AccountOrder) => ["cancelled", "failed", "expired"].includes(o.status);
const awaitingPayment = (o: AccountOrder) => o.paymentMethod === "payhere" && o.status === "pending";

/** The status badge for one stall's part of an order. */
function partStatus(order: AccountOrder, part: StallPart) {
  if (isCancelled(order)) return { label: order.status === "expired" ? "Expired" : "Cancelled", tone: "cancelled" };
  if (awaitingPayment(order)) return { label: "Awaiting payment", tone: "waiting" };
  if (part.pickupStatus === "delivered") return { label: "Collected", tone: "done" };
  if (part.pickupStatus === "ready") return { label: "Ready to collect", tone: "ready" };
  return { label: "Being packed", tone: "packing" };
}

/** A pickup pass exists for paid (or pay-at-counter) parts that haven't been collected. */
const hasPass = (order: AccountOrder, part: StallPart) =>
  !isCancelled(order) && !awaitingPayment(order) && part.pickupStatus !== "delivered" && part.stall.id != null;

const itemsTitle = (part: StallPart) => {
  const names = part.items.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.name ?? "Item"}`);
  return names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(", ");
};

const orderDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

const where = (e: StallPart["event"]) => (e ? [e.location, e.city].filter(Boolean).join(", ") : "");

function readTab(): Tab {
  const t = new URLSearchParams(window.location.search).get("tab");
  return t === "passes" || t === "profile" ? t : "orders";
}

function OrdersPane({ orders }: { orders: AccountOrder[] }) {
  if (orders.length === 0) {
    return (
      <div className="empty-state">
        <h3 className="empty-state__title">No orders yet</h3>
        <p>When you order from a stall, it’ll show up here with its pickup status.</p>
        <Link className="btn-tgn btn-tgn--orange" href="/products">Browse grabs</Link>
      </div>
    );
  }
  return (
    <>
      {orders.flatMap((order) =>
        order.stalls.map((part) => {
          const status = partStatus(order, part);
          // A single-stall order shows what was charged; otherwise the stall's share before discounts.
          const amount =
            order.stalls.length === 1 ? order.total : part.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
          return (
            <article className="order-row" key={`${order.id}-${part.stall.id}`}>
              <div>
                <h3 className="order-row__title">{itemsTitle(part)}</h3>
                <p>
                  Order #{order.id} · {orderDate(order.createdAt)}
                  {part.stall.name ? ` · ${part.stall.name}` : ""}
                  {order.paymentMethod === "cod" && !isCancelled(order) && part.pickupStatus !== "delivered"
                    ? " · Pay at the counter"
                    : ""}
                  <br />
                  {awaitingPayment(order) ? (
                    <Link href={`/payment/cancel/${order.id}`}>Payment details</Link>
                  ) : (
                    <Link href={`/payment/thank-you/${order.id}`}>View order</Link>
                  )}
                </p>
              </div>
              <span className={`status status--${status.tone}`}>{status.label}</span>
              <strong>{formatRs(amount)}</strong>
            </article>
          );
        }),
      )}
    </>
  );
}

function PassesPane({ orders }: { orders: AccountOrder[] }) {
  const passes = orders.flatMap((order) =>
    order.stalls.filter((part) => hasPass(order, part)).map((part) => ({ order, part })),
  );
  if (passes.length === 0) {
    return (
      <div className="empty-state">
        <h3 className="empty-state__title">No passes to show</h3>
        <p>Passes for orders you haven’t collected yet appear here. Show the code at the stall counter.</p>
      </div>
    );
  }
  return (
    <>
      {passes.map(({ order, part }) => {
        const status = partStatus(order, part);
        return (
          <article className="pass" key={`${order.id}-${part.stall.id}`}>
            <QRCodeSVG
              className="pass__qr"
              role="img"
              aria-label={`Pickup code for order ${order.id} at ${part.stall.name ?? "the stall"}`}
              value={pickupQrValue(
                order.id,
                part.stall.id!,
                part.items.filter((i) => i.productId != null).map((i) => ({ productId: i.productId!, quantity: i.quantity })),
              )}
              size={600}
              marginSize={2}
            />
            <div>
              <span className={`status status--${status.tone}`}>{status.label}</span>
              <h3 className="pass__title">{part.event?.name ?? part.stall.name}</h3>
              <p>
                {part.stall.name}
                {part.stall.location ? ` · ${part.stall.location}` : ""}
                {part.event && (
                  <>
                    <br />
                    {where(part.event)} · {formatDateRange(part.event.startDate, part.event.endDate)}
                  </>
                )}
              </p>
              <p>{itemsTitle(part)}</p>
              <p className="pass__note">
                Order #{order.id}. Show this code at the stall counter
                {order.paymentMethod === "cod" ? " and pay when you collect" : ""}.
              </p>
            </div>
          </article>
        );
      })}
    </>
  );
}

function ProfilePane() {
  const { user, profile } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);
  const initial = useMemo(
    () => ({
      fullName: [profile?.firstName, profile?.middleName, profile?.lastName].filter(Boolean).join(" "),
      phone: profile?.phoneNumber ?? "",
      email: user?.email ?? "",
    }),
    [user, profile],
  );
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof initial, string>>>({});
  const [status, setStatus] = useState("");
  const [dirty, setDirty] = useState(false);

  // Fill the form once the profile arrives, unless the visitor has started typing.
  useEffect(() => {
    if (!dirty) setF(initial);
  }, [initial, dirty]);

  const save = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PUT", "/api/user/profile", {
        fullName: f.fullName.trim(),
        phoneNumber: f.phone.trim(),
        email: f.email.trim(),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/user/profile"] });
      setDirty(false);
      setStatus("Your changes are saved.");
    },
    onError: (err: Error) => setStatus(apiErrorMessage(err, "We couldn’t save your changes. Please try again.")),
  });

  const validate = (v: typeof f) => ({
    fullName: v.fullName.trim() ? undefined : "Please enter your full name.",
    phone: PHONE_RE.test(v.phone.trim()) ? undefined : "Enter a valid mobile number, e.g. 077 123 4567.",
    email: EMAIL_RE.test(v.email.trim()) ? undefined : "Enter a valid email address, e.g. name@example.com.",
  });

  const set = (key: keyof typeof f, value: string) => {
    const next = { ...f, [key]: value };
    setF(next);
    setDirty(true);
    setStatus("");
    if (errors[key]) setErrors((e) => ({ ...e, [key]: validate(next)[key] }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(f);
    setErrors(found);
    const first = (Object.keys(found) as (keyof typeof found)[]).find((k) => found[k]);
    if (first) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return setStatus("");
    }
    save.mutate();
  };

  return (
    <div className="form-card">
      <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
        <Field id="a-name" name="fullName" label="Full name" autoComplete="name" required
          value={f.fullName} error={errors.fullName} onChange={(e) => set("fullName", e.target.value)} />
        <Field id="a-phone" name="phone" label="Mobile number" type="tel" autoComplete="tel" required
          value={f.phone} error={errors.phone} onChange={(e) => set("phone", e.target.value)} />
        <Field id="a-email" name="email" label="Email address" type="email" autoComplete="email" full required
          value={f.email} error={errors.email} onChange={(e) => set("email", e.target.value)} />
        <div className="form-field form-field--full">
          <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save changes"}
          </button>
          <p className="form-status" role="status">{status}</p>
        </div>
      </form>
    </div>
  );
}

/** The visitor's account (tabgrabnow/account.html): orders, pickup passes and profile. */
export default function AccountPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { user, logoutMutation } = useAuth();
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<Tab>(readTab);

  const { data: orders = [], isLoading } = useQuery<AccountOrder[]>({
    queryKey: ["/api/user/orders/details"],
    enabled: !!user,
  });

  usePageMotion(rootRef, !isLoading);

  const changeTab = (value: string) => {
    setTab(value as Tab);
    // ?tab= keeps the open section on reload and makes it linkable.
    window.history.replaceState(null, "", value === "orders" ? "/profile" : `/profile?tab=${value}`);
  };

  const dashboard = user ? DASHBOARDS[user.role] : undefined;

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero page-hero--plain" aria-labelledby="page-title">
        <div className="tgn-container page-hero__content">
          <h1 className="page-hero__title" id="page-title" data-split>Your account</h1>
          <p className="page-hero__lead" data-reveal>Orders, pickup passes and personal details in one place.</p>
        </div>
      </section>

      <section className="shop" aria-label="Account">
        <div className="tgn-container">
          <Tabs.Root className="account" value={tab} onValueChange={changeTab}>
            <div className="account__side">
              <Tabs.List className="account__nav" aria-label="Account sections">
                {TABS.map((t) => (
                  <Tabs.Trigger className="account__tab" value={t.value} key={t.value}>
                    <i className={`fa-solid ${t.icon}`} aria-hidden="true" /> {t.label}
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
              <div className="account__links">
                {dashboard && (
                  <Link className="account__tab" href={dashboard}>
                    <i className="fa-solid fa-gauge" aria-hidden="true" /> Dashboard
                  </Link>
                )}
                <button
                  className="account__tab"
                  type="button"
                  disabled={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate(undefined, { onSuccess: () => setLocation("/") })}
                >
                  <i className="fa-solid fa-right-from-bracket" aria-hidden="true" /> Log out
                </button>
              </div>
            </div>

            <div>
              <Tabs.Content value="orders">
                <h2 className="account__title">Orders</h2>
                {isLoading ? <p className="listing__count" role="status">Loading your orders…</p> : <OrdersPane orders={orders} />}
              </Tabs.Content>
              <Tabs.Content value="passes">
                <h2 className="account__title">Pickup passes</h2>
                {isLoading ? <p className="listing__count" role="status">Loading your passes…</p> : <PassesPane orders={orders} />}
              </Tabs.Content>
              <Tabs.Content value="profile">
                <h2 className="account__title">Profile</h2>
                <ProfilePane />
              </Tabs.Content>
            </div>
          </Tabs.Root>
        </div>
      </section>
    </div>
  );
}
