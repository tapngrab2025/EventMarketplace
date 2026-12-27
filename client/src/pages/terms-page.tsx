import { Link } from "wouter";
import { LegalPage, type LegalSection } from "@/components/public/LegalPage";

/*
 * Wording follows tabgrabnow/terms.html, changed where the app works differently: orders can
 * be paid at the counter, and customers cancel through support rather than a button.
 * This is design copy, not legal advice: have it reviewed before launch.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "about-terms",
    title: "About these terms",
    body: (
      <p>
        These terms apply when you browse, order or sell through Tap Grab Now. By placing an order or opening a stall, you
        agree to them.
      </p>
    ),
  },
  {
    id: "orders",
    title: "Orders and prices",
    body: (
      <>
        <p>
          Each vendor sets their own products, prices and stock. Prices are shown in Sri Lankan rupees (LKR). If you pay
          online, your order is confirmed once payment succeeds. If you choose to pay at the counter, it is confirmed when
          you place it, and you pay the stall when you collect. Either way, you receive a pickup pass for each stall.
        </p>
        <p>Your purchase is from the vendor. Tap Grab Now provides the ordering, payment and pickup service.</p>
      </>
    ),
  },
  {
    id: "pickup",
    title: "Collecting your order",
    body: (
      <>
        <p>
          Show your pickup pass at the stall named on it, during event hours. Anyone who has your pass can collect your
          order, so keep it private.
        </p>
        <p>If an order is not collected before the event closes, contact the vendor. Fresh food may not be kept.</p>
      </>
    ),
  },
  {
    id: "refunds",
    title: "Refund policy",
    body: (
      <>
        <ul>
          <li>
            <strong>Before packing:</strong> <Link href="/contact?topic=order">contact us</Link> with your order number
            and we’ll cancel it for a full refund.
          </li>
          <li>
            <strong>After packing:</strong> the order can’t be cancelled, unless the item is faulty or wrong.
          </li>
          <li>
            <strong>Vendor can’t fulfil it:</strong> you receive a full refund.
          </li>
          <li>
            <strong>Event cancelled:</strong> uncollected orders are refunded in full.
          </li>
          <li>
            <strong>Faulty or wrong item:</strong> tell the stall or contact us as soon as you can, with a photo if
            possible.
          </li>
        </ul>
        <p>
          Refunds for online payments go to your original payment method within 5 to 7 working days. Your bank may take
          longer to show it. Nothing here limits your rights under Sri Lankan law.
        </p>
      </>
    ),
  },
  {
    id: "vendors",
    title: "Vendor responsibilities",
    body: (
      <p>
        Vendors must describe products accurately, keep stock up to date, follow food safety and consumer laws, and hand
        over paid orders. Fees are set out in the vendor’s chosen plan.
      </p>
    ),
  },
  {
    id: "accounts",
    title: "Your account",
    body: (
      <p>
        Keep your password safe and your details current. We may suspend accounts used for fraud, abuse or unlawful
        activity.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Our responsibility",
    body: (
      <p>
        We aim to keep the service available and accurate, but we can’t promise it will never be interrupted. Event dates,
        venues and entry rules are set by the organiser.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <p>
        We may update these terms and will post the new version here. Questions? <Link href="/contact">Contact us</Link>.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      lead="The rules for using Tap Grab Now, written as plainly as we can."
      sections={SECTIONS}
    />
  );
}
