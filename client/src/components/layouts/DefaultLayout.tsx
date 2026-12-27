import { ReactNode, useEffect } from "react";
import { SiteHeader } from "@/components/public/SiteHeader";
import { SiteFooter } from "@/components/public/SiteFooter";
import { NewsletterSection } from "@/components/public/NewsletterSection";
import "@/styles/tgn/index.css";

interface DefaultLayoutProps {
  children: ReactNode;
  /** Kept for existing routes; the new header needs no special mode. */
  transparentHeader?: boolean;
  /** The design shows the newsletter band on content pages, not on account, cart, checkout or auth. */
  newsletter?: boolean;
}

/**
 * Public site layout (Tap Grab Now design). Only the header, newsletter and footer carry the
 * `tgn` class: page content opts in itself as each page moves to the new design, so pages still
 * built with Tailwind are not restyled by the design CSS.
 */
export function DefaultLayout({ children, newsletter = true }: DefaultLayoutProps) {
  // html-level rules from the design (smooth scrolling, sticky-header scroll padding).
  useEffect(() => {
    document.documentElement.classList.add("tgn-html");
    return () => document.documentElement.classList.remove("tgn-html");
  }, []);

  return (
    <>
      <div className="tgn">
        <a className="skip-link visually-hidden-focusable" href="#main">
          Skip to main content
        </a>
        <SiteHeader />
      </div>
      <main id="main">{children}</main>
      <div className="tgn">
        {newsletter && <NewsletterSection />}
        <SiteFooter compact={!newsletter} />
      </div>
    </>
  );
}
