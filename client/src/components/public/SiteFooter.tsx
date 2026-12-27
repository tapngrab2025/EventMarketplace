import { Link } from "wouter";
import logoWhite from "@/assets/tgn/logo-white.png";

const columns = [
  {
    heading: "Explore",
    links: [
      { label: "Events", href: "/events" },
      { label: "Grabs", href: "/products" },
      { label: "How it works", href: "/#how-it-works" },
    ],
  },
  {
    heading: "Business",
    links: [
      { label: "Sell with us", href: "/vendors" },
      { label: "List your event", href: "/contact?topic=event" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About us", href: "/about" },
      { label: "Help centre", href: "/help" },
      { label: "Contact", href: "/contact" },
    ],
  },
];

const legal = [
  { label: "Terms & Conditions", href: "/terms" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Refund Policy", href: "/terms#refunds" },
];

/** `compact` is the footer the design uses on pages without the newsletter band. */
export function SiteFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer className={`site-footer${compact ? " site-footer--compact" : ""}`}>
      <div className="tgn-container">
        <div className="site-footer__grid">
          <div>
            <Link className="site-footer__logo" href="/" aria-label="Tap Grab Now home">
              <img src={logoWhite} width={134} height={98} alt="Tap Grab Now" loading="lazy" />
            </Link>
            <p className="site-footer__about">
              Sri Lanka’s real-time event commerce platform. Instant checkout, reserved drops and fast
              venue collection for visitors, vendors and organisers.
            </p>
          </div>

          <nav className="site-footer__cols" aria-label="Footer">
            {columns.map((col) => (
              <div key={col.heading}>
                <h2 className="site-footer__heading">{col.heading}</h2>
                <ul className="site-footer__links">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      <Link className="site-footer__link" href={link.href}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="site-footer__bottom">
          <p>© {new Date().getFullYear()} Tap Grab Now. Colombo, Sri Lanka.</p>
          <ul className="site-footer__legal">
            {legal.map((link) => (
              <li key={link.href}>
                <Link className="site-footer__link" href={link.href}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
