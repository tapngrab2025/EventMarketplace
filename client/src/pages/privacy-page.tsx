import { Link } from "wouter";
import { LegalPage, type LegalSection } from "@/components/public/LegalPage";

/*
 * Wording follows tabgrabnow/privacy.html, changed where the app works differently: the cart
 * is kept on our server against a cookie, not in browser storage, and there are no text
 * alerts. This is design copy, not legal advice: have it reviewed before launch.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "collect",
    title: "What we collect",
    body: (
      <>
        <ul>
          <li>
            <strong>Details you give us:</strong> name, email address, mobile number and messages.
          </li>
          <li>
            <strong>Order details:</strong> items, stall, event and pickup status.
          </li>
          <li>
            <strong>Vendor details:</strong> business and payout information.
          </li>
          <li>
            <strong>Technical details:</strong> device, browser and how the site is used.
          </li>
        </ul>
        <p>Card details are handled by the payment provider, PayHere. We do not see or store card numbers.</p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use it",
    body: (
      <p>
        We use your information to process orders, keep you updated about them, provide support, prevent fraud and
        improve the service. We send marketing only if you ask for it.
      </p>
    ),
  },
  {
    id: "share",
    title: "Who we share it with",
    body: (
      <p>
        We share what is needed with the vendor fulfilling your order, payment providers and companies that help us run
        the service. We do not sell your personal information.
      </p>
    ),
  },
  {
    id: "storage",
    title: "Cookies",
    body: (
      <>
        <p>
          We use a cookie to keep you logged in. If you shop without logging in, another cookie links your browser to your
          cart, so it is there when you come back and moves to your account when you log in.
        </p>
        <p>Clearing your browser’s cookies logs you out and starts a new cart.</p>
      </>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: (
      <p>
        We keep information for as long as it is needed for your orders, our legal duties and resolving disputes. After
        that, it is deleted or made anonymous.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your choices",
    body: (
      <p>
        You can ask to see, correct or delete your personal information, or withdraw your consent to marketing. You can
        change your name, email and phone number yourself in <Link href="/profile?tab=profile">your account</Link>. We
        may need to confirm your identity first.
      </p>
    ),
  },
  {
    id: "security",
    title: "Keeping it safe",
    body: (
      <p>
        We use reasonable technical and organisational measures to protect your information. No online service can
        promise complete security.
      </p>
    ),
  },
  {
    id: "contact-privacy",
    title: "Contact us",
    body: (
      <p>
        For privacy questions, <Link href="/contact?topic=account">send us a message</Link> about your account.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      lead="What we collect, why we need it and the choices you have."
      sections={SECTIONS}
    />
  );
}
