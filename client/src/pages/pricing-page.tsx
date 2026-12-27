import { useRef } from "react";
import { Link } from "wouter";
import { usePageMotion } from "@/components/public/usePageMotion";
import { FaqAccordion, type Faq } from "@/components/public/FaqAccordion";
import shapeLeft from "@/assets/tgn/home/floating-element-1.png";
import shapeRight from "@/assets/tgn/home/floating-element-2.png";

/*
 * Plans, fees and the comparison table are the design's introductory rates. They're shown
 * to vendors only; nothing in checkout charges them yet.
 */
const PLANS = [
  {
    name: "Starter",
    text: "For a first event or an occasional stall.",
    price: "Rs. 0",
    unit: "+ 5% per order",
    points: ["Up to 25 products", "QR standee artwork", "Pickup pass scanning", "Email support"],
    cta: { label: "Start free", href: "/vendors#apply", style: "outline" },
  },
  {
    name: "Growth",
    tag: "Best for regular sellers",
    text: "For vendors who trade at several events.",
    price: "Rs. 4,900",
    unit: "per event + 3% per order",
    points: ["Unlimited products", "Sales reports", "Featured placement", "Priority support"],
    cta: { label: "Choose Growth", href: "/vendors#apply", style: "orange" },
  },
  {
    name: "Organiser",
    text: "For events that want every stall online.",
    price: "Let’s talk",
    unit: "custom pricing",
    points: ["Event page and stall list", "Multi-stall dashboard", "Vendor onboarding", "Named account contact"],
    cta: { label: "Contact sales", href: "/contact?topic=event", style: "navy" },
  },
];

/** true = included, false = not included, text = shown as is. Columns: Starter, Growth, Organiser. */
const COMPARE: [string, ...(boolean | string)[]][] = [
  ["Online stall menu", true, true, true],
  ["QR standee artwork", true, true, true],
  ["Pickup pass scanning", true, true, true],
  ["Live stock updates", true, true, true],
  ["Products on your menu", "Up to 25", "Unlimited", "Unlimited"],
  ["Sales reports", false, true, true],
  ["Featured placement", false, true, true],
  ["Multi-stall dashboard", false, false, true],
  ["Named account contact", false, false, true],
];

const FAQS: Faq[] = [
  { q: "What does 5% per order mean?", a: "On a Rs. 1,000 order, the Starter fee is Rs. 50. You only pay it when an order is paid." },
  {
    q: "When should I choose Growth?",
    a: "Growth suits higher sales. Because its order fee is 2% lower, the Rs. 4,900 event fee pays for itself once you sell Rs. 245,000 at an event.",
  },
  { q: "Do visitors pay a booking fee?", a: "No. Visitors pay the price shown on the stall’s menu." },
  { q: "Can I change plans?", a: "Yes. Choose a different plan for your next event whenever you like." },
];

function Cell({ value }: { value: boolean | string }) {
  if (typeof value === "string") return <td>{value}</td>;
  return value ? (
    <td><i className="fa-solid fa-check" aria-hidden="true" /><span className="visually-hidden">Included</span></td>
  ) : (
    <td><span aria-hidden="true">–</span><span className="visually-hidden">Not included</span></td>
  );
}

/** Vendor pricing (tabgrabnow/pricing.html). */
export default function PricingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageMotion(rootRef, true);

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero" aria-labelledby="page-title">
        <img className="page-hero__shape page-hero__shape--left" src={shapeLeft} width={571} height={367} alt="" />
        <img className="page-hero__shape page-hero__shape--right" src={shapeRight} width={965} height={1024} alt="" />
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>Pricing</span>
          <h1 className="page-hero__title" id="page-title" data-split>
            Start free. <span className="section-title__accent">Pay as you sell.</span>
          </h1>
          <p className="page-hero__lead" data-reveal>
            Visitors never pay to use Tap Grab Now. Vendors choose the plan that fits how often they trade.
          </p>
        </div>
      </section>

      <section className="section section--tight" aria-label="Plans">
        <div className="tgn-container">
          <div className="price-grid">
            {PLANS.map((plan) => (
              <article className={`price-card${plan.tag ? " price-card--highlight" : ""}`} data-reveal key={plan.name}>
                {plan.tag && <span className="price-card__tag">{plan.tag}</span>}
                <h2 className="price-card__name">{plan.name}</h2>
                <p className="price-card__text">{plan.text}</p>
                <p className="price-card__price">
                  {plan.price} <span className="price-card__unit">{plan.unit}</span>
                </p>
                <ul className="check-list">
                  {plan.points.map((p) => (
                    <li key={p}><i className="fa-solid fa-check" aria-hidden="true" /> {p}</li>
                  ))}
                </ul>
                <Link className={`btn-tgn btn-tgn--${plan.cta.style}`} href={plan.cta.href}>{plan.cta.label}</Link>
              </article>
            ))}
          </div>
          <p className="note" data-reveal>
            Introductory rates in Sri Lankan rupees. Your final rate is confirmed in writing before you start selling.
          </p>
        </div>
      </section>

      <section className="section section--sky" aria-labelledby="compare-title">
        <div className="tgn-container">
          <div className="section-head">
            <span className="eyebrow" data-reveal>Compare plans</span>
            <h2 className="section-title section-head__title" id="compare-title" data-split>What’s included</h2>
          </div>
          {/* Focusable so keyboard users can scroll the table sideways on small screens. */}
          <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="compare-title">
            <table className="compare">
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  {PLANS.map((p) => <th scope="col" key={p.name}>{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {COMPARE.map(([feature, ...values]) => (
                  <tr key={feature}>
                    <th scope="row">{feature}</th>
                    {values.map((v, i) => <Cell value={v} key={i} />)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="pfaq-title">
        <div className="tgn-container narrow">
          <div className="section-head section-head--center">
            <span className="eyebrow" data-reveal>Pricing questions</span>
            <h2 className="section-title section-head__title" id="pfaq-title" data-split>No surprises</h2>
          </div>
          <FaqAccordion items={FAQS} />
        </div>
      </section>

      <section className="cta-band" aria-labelledby="cta-title">
        <div className="tgn-container">
          <div className="cta-band__card" data-reveal>
            <div>
              <h2 className="cta-band__title" id="cta-title">Try it at your next event</h2>
              <p className="cta-band__text">Open a Starter stall for free. Upgrade only if you need more.</p>
            </div>
            <div className="cta-band__actions">
              <Link className="btn-tgn btn-tgn--orange" href="/vendors#apply">
                Start free <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
