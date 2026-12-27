import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import type { Event } from "@shared/schema";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import logo from "@/assets/tgn/logo.png";

export const primaryNav = [
  { label: "Events", href: "/events" },
  { label: "Grabs", href: "/products" },
  { label: "Sell with us", href: "/vendors" },
  { label: "Pricing", href: "/pricing" },
  { label: "Help", href: "/help" },
];

function getDashboardHref(role?: string) {
  if (role === "vendor") return "/vendor";
  if (role === "admin") return "/admin";
  if (role === "organizer") return "/organizer";
  return null;
}

function isActive(location: string, href: string) {
  return location === href || location.startsWith(`${href}/`);
}

/** Thin bar above the header linking to an event that is running right now. */
function AnnouncementBar() {
  const { data: events } = useQuery<Event[]>({ queryKey: ["/api/events"] });
  const now = Date.now();
  const live = events?.find(
    (e) => e.approved && !e.archived && +new Date(e.startDate) <= now && now <= +new Date(e.endDate)
  );
  if (!live) return null;

  return (
    <div className="announcement-bar">
      <Link className="announcement-bar__link" href={`/event/${live.id}`}>
        {live.name} is live: pre-order from its stalls and collect without queuing{" "}
        <i className="fa-solid fa-arrow-right" aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * Once the header scrolls out of view it comes back as a slim fixed bar (site-header--stuck);
 * a spacer keeps its place so the page does not jump. Same behaviour as tabgrabnow/script.js.
 */
function useStickyHeader() {
  const headerRef = useRef<HTMLElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const [spacerHeight, setSpacerHeight] = useState(0);

  useLayoutEffect(() => {
    let queued = false;
    let isStuck = false;

    const update = () => {
      queued = false;
      const header = headerRef.current;
      const spacer = spacerRef.current;
      if (!header || !spacer) return;
      const top = (isStuck ? spacer : header).getBoundingClientRect().top;
      if (!isStuck && top + header.offsetHeight < 0) {
        setSpacerHeight(header.offsetHeight); // measured: differs per breakpoint
        isStuck = true;
        setStuck(true);
      } else if (isStuck && top >= 0) {
        isStuck = false;
        setStuck(false);
      }
    };
    const queue = () => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    update();
    return () => {
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, []);

  return { headerRef, spacerRef, stuck, spacerHeight };
}

function AccountButton() {
  const { user, logoutMutation } = useAuth();
  const [, setLocation] = useLocation();

  if (!user) {
    return (
      <Link className="site-header__cart site-header__account" href="/login" aria-label="Log in to your account">
        <i className="fa-solid fa-user" aria-hidden="true" />
      </Link>
    );
  }

  const dashboardHref = getDashboardHref(user.role);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className="site-header__cart site-header__account" type="button" aria-label="Your account">
          <i className="fa-solid fa-user" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="tgn tgn-account-menu" align="end" sideOffset={8}>
          <p className="tgn-account-menu__name">{user.username}</p>
          <DropdownMenu.Item className="tgn-account-menu__item" onSelect={() => setLocation("/profile")}>
            <i className="fa-solid fa-user" aria-hidden="true" /> Your account
          </DropdownMenu.Item>
          {dashboardHref && (
            <DropdownMenu.Item className="tgn-account-menu__item" onSelect={() => setLocation(dashboardHref)}>
              <i className="fa-solid fa-chart-line" aria-hidden="true" /> Dashboard
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item
            className="tgn-account-menu__item"
            disabled={logoutMutation.isPending}
            onSelect={() => logoutMutation.mutate(undefined, { onSuccess: () => setLocation("/") })}
          >
            <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" /> Log out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Cart icon with the number of items; links to the cart page. */
function CartButton() {
  const { cartItems } = useCart();
  const count = cartItems?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <Link className="site-header__cart" href="/cart" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>
      <i className="fa-solid fa-cart-plus" aria-hidden="true" />
      <span className="site-header__cart-count" hidden={count === 0}>
        {count}
      </span>
    </Link>
  );
}

function MobileMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [location] = useLocation();
  const { user, logoutMutation } = useAuth();
  const dashboardHref = getDashboardHref(user?.role);
  const close = () => onOpenChange(false);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="tgn-offcanvas-backdrop" />
        <Dialog.Content className="tgn offcanvas offcanvas-end mobile-menu" aria-describedby={undefined}>
          <div className="offcanvas-header">
            <img src={logo} width={72} height={52} alt="" />
            <Dialog.Title className="visually-hidden">Menu</Dialog.Title>
            <Dialog.Close className="btn-close" aria-label="Close menu" />
          </div>
          <div className="offcanvas-body">
            <ul className="mobile-menu__list">
              {primaryNav.map((item) => (
                <li key={item.href}>
                  <Link
                    className="mobile-menu__link"
                    href={item.href}
                    aria-current={isActive(location, item.href) ? "page" : undefined}
                    onClick={close}
                  >
                    {item.label === "Help" ? "Help centre" : item.label}
                  </Link>
                </li>
              ))}
              {user ? (
                <>
                  <li>
                    <Link className="mobile-menu__link" href="/profile" onClick={close}>Your account</Link>
                  </li>
                  {dashboardHref && (
                    <li>
                      <Link className="mobile-menu__link" href={dashboardHref} onClick={close}>Dashboard</Link>
                    </li>
                  )}
                  <li>
                    <button
                      className="mobile-menu__link tgn-mobile-menu__button"
                      type="button"
                      disabled={logoutMutation.isPending}
                      onClick={() => {
                        close();
                        logoutMutation.mutate();
                      }}
                    >
                      Log out
                    </button>
                  </li>
                </>
              ) : (
                <li>
                  <Link className="mobile-menu__link" href="/login" onClick={close}>Log in</Link>
                </li>
              )}
            </ul>
            <Link className="btn-tgn btn-tgn--orange btn-tgn--block" href="/events" onClick={close}>
              Find an Event
            </Link>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function SiteHeader() {
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { headerRef, spacerRef, stuck, spacerHeight } = useStickyHeader();

  // Close the mobile menu when the route changes (e.g. browser back).
  useEffect(() => setMenuOpen(false), [location]);

  return (
    <>
      <AnnouncementBar />
      <div ref={spacerRef} aria-hidden="true" hidden={!stuck} style={{ height: spacerHeight }} />
      <header ref={headerRef} className={`site-header${stuck ? " site-header--stuck" : ""}`}>
        <div className="tgn-container site-header__inner">
          <Link className="site-header__logo" href="/" aria-label="Tap Grab Now home">
            <img src={logo} width={103} height={75} alt="Tap Grab Now" />
          </Link>

          <nav className="site-header__nav" aria-label="Primary">
            <ul className="site-nav">
              {primaryNav.map((item) => {
                const active = isActive(location, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      className={`site-nav__link${active ? " site-nav__link--active" : ""}`}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="site-header__actions">
            <AccountButton />
            <CartButton />
            <Link className="btn-tgn btn-tgn--orange site-header__cta" href="/events">
              Find an Event
            </Link>
            <button
              className="site-header__toggle"
              type="button"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <i className="fa-solid fa-bars" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
      <MobileMenu open={menuOpen} onOpenChange={setMenuOpen} />
    </>
  );
}
