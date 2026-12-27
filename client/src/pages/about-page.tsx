import { useRef } from "react";
import { Link } from "wouter";
import { usePageMotion } from "@/components/public/usePageMotion";
import shapeLeft from "@/assets/tgn/home/floating-element-1.png";
import shapeRight from "@/assets/tgn/home/floating-element-2.png";
import bookFair from "@/assets/tgn/about/event-book-fair.webp";

const VALUES = [
  { icon: "fa-bolt", title: "Keep it quick", text: "If a step doesn’t help someone order or collect, we take it out." },
  { icon: "fa-handshake", title: "Be fair to small stalls", text: "A one-table seller should get the same tools as a big brand." },
  { icon: "fa-eye", title: "Say it plainly", text: "Clear prices, clear fees and clear pickup details, every time." },
  { icon: "fa-location-dot", title: "Build for here", text: "Local events, local wallets and prices in Sri Lankan rupees." },
];

const AUDIENCES = [
  { icon: "fa-ticket", title: "Visitors", text: "Find events, order ahead and collect without the wait.", href: "/events", link: "Browse events" },
  { icon: "fa-store", title: "Vendors", text: "Take paid orders early and keep the counter moving.", href: "/vendors", link: "Sell with us" },
  {
    icon: "fa-calendar-days",
    title: "Organisers",
    text: "Offer calmer aisles and give every stall a place online.",
    href: "/contact?topic=event",
    link: "List your event",
  },
];

/** About us (tabgrabnow/about.html). Static copy. */
export default function AboutPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageMotion(rootRef, true);

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero" aria-labelledby="page-title">
        <img className="page-hero__shape page-hero__shape--left" src={shapeLeft} width={571} height={367} alt="" />
        <img className="page-hero__shape page-hero__shape--right" src={shapeRight} width={965} height={1024} alt="" />
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>About us</span>
          <h1 className="page-hero__title" id="page-title" data-split>
            Less waiting. <span className="section-title__accent">More event.</span>
          </h1>
          <p className="page-hero__lead" data-reveal>
            We’re building a simpler way to shop at Sri Lanka’s fairs, festivals and markets.
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="story-title">
        <div className="tgn-container split split--center">
          <div className="media-frame" data-reveal>
            <img src={bookFair} width={650} height={580} alt="A busy hall of bookshop stalls at an event" />
          </div>
          <div>
            <div className="section-head">
              <span className="eyebrow" data-reveal>Our story</span>
              <h2 className="section-title section-head__title" id="story-title" data-split>
                It starts <span className="section-title__accent">with a queue</span>
              </h2>
            </div>
            <div className="tgn-prose" data-reveal>
              <p>
                Everyone who loves events knows the feeling. The stall you came for has a line around the corner, and the
                thing you wanted may be gone by the time you reach the front.
              </p>
              <p>The vendor isn’t enjoying it either. They’re taking orders, counting change and packing bags all at once.</p>
              <p>
                Tap Grab Now separates the choosing and paying from the collecting. Visitors order when it suits them.
                Vendors pack at their own pace. Pickup takes one scan.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="panel panel--navy" aria-labelledby="mission-title">
        <div className="tgn-container panel__statement">
          <span className="eyebrow eyebrow--orange" data-reveal>Our mission</span>
          <h2 className="section-title section-title--light" id="mission-title" data-split>
            Give people their <span className="section-title__accent">event time back.</span>
          </h2>
        </div>
      </section>

      <section className="section" aria-labelledby="values-title">
        <div className="tgn-container">
          <div className="section-head">
            <span className="eyebrow" data-reveal>What guides us</span>
            <h2 className="section-title section-head__title" id="values-title" data-split>
              Simple rules, <span className="section-title__accent">kept well</span>
            </h2>
          </div>
          <div className="feature-grid feature-grid--4">
            {VALUES.map((v) => (
              <article className="feature-card" data-reveal key={v.title}>
                <span className="feature-card__icon"><i className={`fa-solid ${v.icon}`} aria-hidden="true" /></span>
                <h3 className="feature-card__title">{v.title}</h3>
                <p className="feature-card__text">{v.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--sky" aria-labelledby="who-title">
        <div className="tgn-container">
          <div className="section-head">
            <span className="eyebrow" data-reveal>Who we serve</span>
            <h2 className="section-title section-head__title" id="who-title" data-split>
              One platform, <span className="section-title__accent">three happy crowds</span>
            </h2>
          </div>
          <div className="feature-grid feature-grid--3">
            {AUDIENCES.map((a) => (
              <article className="feature-card" data-reveal key={a.title}>
                <span className="feature-card__icon"><i className={`fa-solid ${a.icon}`} aria-hidden="true" /></span>
                <h3 className="feature-card__title">{a.title}</h3>
                <p className="feature-card__text">
                  {a.text} <Link href={a.href}>{a.link}</Link>
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-band" aria-labelledby="cta-title">
        <div className="tgn-container">
          <div className="cta-band__card" data-reveal>
            <div>
              <h2 className="cta-band__title" id="cta-title">Come and say hello</h2>
              <p className="cta-band__text">Questions, ideas or an event in mind? We’d love to hear from you.</p>
            </div>
            <div className="cta-band__actions">
              <Link className="btn-tgn btn-tgn--orange" href="/contact">
                Contact us <i className="fa-solid fa-arrow-right btn-tgn__icon" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
