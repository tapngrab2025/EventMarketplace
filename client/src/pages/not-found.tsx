import type { ReactNode } from "react";
import { Link } from "wouter";
import { DefaultLayout } from "@/components/layouts/DefaultLayout";
import shapeLeft from "@/assets/tgn/home/floating-element-1.png";
import shapeRight from "@/assets/tgn/home/floating-element-2.png";

type NotFoundContentProps = {
  title?: string;
  lead?: string;
  /** Buttons under the message; defaults to Go home and Browse events. */
  actions?: ReactNode;
};

/**
 * The design's 404 block (tabgrabnow/404.html), for use inside a page that already has the
 * site layout, e.g. an event or product that doesn't exist. Titles can be swapped per case.
 */
export function NotFoundContent({
  title = "This page has left the queue",
  lead = "The link may be old, or the page may have moved. Let’s get you back to the good stuff.",
  actions,
}: NotFoundContentProps) {
  return (
    <div className="tgn">
      <section className="error-page" aria-labelledby="page-title">
        <img className="page-hero__shape page-hero__shape--left" src={shapeLeft} width={571} height={367} alt="" />
        <img className="page-hero__shape page-hero__shape--right" src={shapeRight} width={965} height={1024} alt="" />
        <div className="tgn-container error-page__content">
          <p className="error-page__code" aria-hidden="true">404</p>
          <h1 className="error-page__title" id="page-title">{title}</h1>
          <p className="page-hero__lead">{lead}</p>
          <div className="page-hero__actions">
            {actions ?? (
              <>
                <Link className="btn-tgn btn-tgn--orange" href="/">Go home</Link>
                <Link className="btn-tgn btn-tgn--outline" href="/events">Browse events</Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** Any address the app doesn't know: the 404 page with the site's header and compact footer. */
export default function NotFound() {
  return (
    <DefaultLayout newsletter={false}>
      <NotFoundContent />
    </DefaultLayout>
  );
}
