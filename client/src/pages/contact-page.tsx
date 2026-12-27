import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { usePageMotion } from "@/components/public/usePageMotion";
import { apiErrorMessage, EMAIL_RE, Field } from "@/components/public/FormField";
import shapeLeft from "@/assets/tgn/home/floating-element-1.png";
import shapeRight from "@/assets/tgn/home/floating-element-2.png";

const TOPICS = [
  { value: "order", label: "An order or pickup" },
  { value: "refund", label: "A refund" },
  { value: "account", label: "My account" },
  { value: "vendor", label: "Selling at an event" },
  { value: "event", label: "Listing my event" },
  { value: "other", label: "Something else" },
];

type Fields = { name: string; email: string; topic: string; orderNumber: string; message: string };

function validate(f: Fields): Partial<Record<keyof Fields, string>> {
  return {
    name: f.name.trim() ? undefined : "Please enter your name.",
    email: EMAIL_RE.test(f.email.trim()) ? undefined : "Enter a valid email address, e.g. name@example.com.",
    topic: f.topic ? undefined : "Choose a topic.",
    message: f.message.trim() ? undefined : "Tell us how we can help.",
  };
}

/** ?topic= and ?order= let other pages open the form ready to go. */
function fromUrl() {
  const p = new URLSearchParams(window.location.search);
  const topic = p.get("topic") ?? "";
  return {
    topic: TOPICS.some((t) => t.value === topic) ? topic : "",
    orderNumber: (p.get("order") ?? "").slice(0, 40),
  };
}

function ContactForm() {
  const { user, profile } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);
  const [f, setF] = useState<Fields>(() => ({ name: "", email: "", message: "", ...fromUrl() }));
  const [website, setWebsite] = useState(""); // honeypot, hidden from people
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [status, setStatus] = useState("");

  // Fill in who's writing when they're logged in, without overwriting what they typed.
  useEffect(() => {
    if (!user) return;
    const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");
    setF((v) => ({ ...v, name: v.name || name, email: v.email || user.email }));
  }, [user, profile]);

  const send = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/contact-messages", {
        name: f.name.trim(),
        email: f.email.trim(),
        topic: f.topic,
        orderNumber: f.orderNumber.trim() || null,
        message: f.message.trim(),
        website,
      });
    },
    onSuccess: () => setStatus(""),
    onError: (err: Error) => setStatus(apiErrorMessage(err, "We couldn’t send your message. Please try again.")),
  });

  const set = (key: keyof Fields, value: string) => {
    const next = { ...f, [key]: value };
    setF(next);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: validate(next)[key] }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(f);
    setErrors(found);
    const first = (Object.keys(found) as (keyof Fields)[]).find((k) => found[k]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return setStatus("Please fix the highlighted fields.");
    }
    setStatus("");
    send.mutate();
  };

  if (send.isSuccess) {
    return (
      <div className="form-card" data-reveal>
        <div className="tgn-sent" role="status" tabIndex={-1} ref={(el) => el?.focus()}>
          <span className="feature-card__icon"><i className="fa-solid fa-check" aria-hidden="true" /></span>
          <h2 className="tgn-sent__title">Message sent</h2>
          <p>Thanks, {f.name.trim().split(/\s+/)[0]}. We’ll reply to {f.email.trim()} as soon as we can.</p>
          <button
            className="btn-tgn btn-tgn--outline"
            type="button"
            onClick={() => {
              setF((v) => ({ ...v, message: "", orderNumber: "" }));
              send.reset();
            }}
          >
            Send another message
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="form-card" data-reveal>
      <h2 className="form-card__title">Send a message</h2>
      <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
        <Field id="c-name" name="name" label="Your name" autoComplete="name" required
          value={f.name} error={errors.name} onChange={(e) => set("name", e.target.value)} />
        <Field id="c-email" name="email" label="Email address" type="email" autoComplete="email" required
          value={f.email} error={errors.email} onChange={(e) => set("email", e.target.value)} />

        <div className="form-field">
          <label className="form-field__label" htmlFor="c-topic">Topic</label>
          <select
            className="form-field__control"
            id="c-topic"
            name="topic"
            required
            aria-invalid={!!errors.topic}
            aria-describedby={errors.topic ? "c-topic-error" : undefined}
            value={f.topic}
            onChange={(e) => set("topic", e.target.value)}
          >
            <option value="">Choose a topic</option>
            {TOPICS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          {errors.topic && <p className="form-field__error" id="c-topic-error">{errors.topic}</p>}
        </div>

        <Field
          id="c-order"
          name="orderNumber"
          label={<>Order number <span className="form-field__optional">(optional)</span></>}
          maxLength={40}
          value={f.orderNumber}
          onChange={(e) => set("orderNumber", e.target.value)}
        />

        <div className="form-field form-field--full">
          <label className="form-field__label" htmlFor="c-message">Message</label>
          <textarea
            className="form-field__control form-field__control--area"
            rows={5}
            id="c-message"
            name="message"
            required
            maxLength={5000}
            aria-invalid={!!errors.message}
            aria-describedby={errors.message ? "c-message-error" : undefined}
            value={f.message}
            onChange={(e) => set("message", e.target.value)}
          />
          {errors.message && <p className="form-field__error" id="c-message-error">{errors.message}</p>}
        </div>

        {/* Bots fill in every field; people never see this one. */}
        <div className="visually-hidden" aria-hidden="true">
          <label htmlFor="c-website">Website</label>
          <input id="c-website" name="website" tabIndex={-1} autoComplete="off"
            value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>

        <div className="form-field form-field--full">
          <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={send.isPending}>
            {send.isPending ? "Sending…" : "Send message"}
          </button>
          <p className="form-status" role="status">{status}</p>
        </div>
      </form>
    </div>
  );
}

/** Contact (tabgrabnow/contact.html). Messages are saved for the team to answer. */
export default function ContactPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageMotion(rootRef, true);

  return (
    <div className="tgn" ref={rootRef}>
      <section className="page-hero" aria-labelledby="page-title">
        <img className="page-hero__shape page-hero__shape--left" src={shapeLeft} width={571} height={367} alt="" />
        <img className="page-hero__shape page-hero__shape--right" src={shapeRight} width={965} height={1024} alt="" />
        <div className="tgn-container page-hero__content">
          <span className="eyebrow" data-reveal>Contact</span>
          <h1 className="page-hero__title" id="page-title" data-split>
            How can <span className="section-title__accent">we help?</span>
          </h1>
          <p className="page-hero__lead" data-reveal>
            Choose a topic and send us a message. For quick answers about orders and pickup, try the help centre first.
          </p>
          <div className="page-hero__actions" data-reveal>
            <Link className="btn-tgn btn-tgn--outline" href="/help">Visit the help centre</Link>
          </div>
        </div>
      </section>

      <section className="section section--tight" aria-label="Contact options">
        <div className="tgn-container split split--form">
          {/* Addresses, hours and location are the design's; check them before launch. */}
          <div className="contact-list">
            <article className="contact-item" data-reveal>
              <span className="feature-card__icon"><i className="fa-solid fa-headset" aria-hidden="true" /></span>
              <div>
                <h2 className="contact-item__title">Orders and pickup</h2>
                <p>Have your order number ready.<br /><a href="mailto:support@tapgrabnow.com">support@tapgrabnow.com</a></p>
              </div>
            </article>
            <article className="contact-item" data-reveal>
              <span className="feature-card__icon"><i className="fa-solid fa-store" aria-hidden="true" /></span>
              <div>
                <h2 className="contact-item__title">Vendors and organisers</h2>
                <p>Selling at an event or planning one.<br /><a href="mailto:sales@tapgrabnow.com">sales@tapgrabnow.com</a></p>
              </div>
            </article>
            <article className="contact-item" data-reveal>
              <span className="feature-card__icon"><i className="fa-solid fa-clock" aria-hidden="true" /></span>
              <div>
                <h2 className="contact-item__title">Support hours</h2>
                <p>Monday to Friday, 9am to 6pm.<br />Event days, until the event closes.</p>
              </div>
            </article>
            <article className="contact-item" data-reveal>
              <span className="feature-card__icon"><i className="fa-solid fa-location-dot" aria-hidden="true" /></span>
              <div>
                <h2 className="contact-item__title">Where we are</h2>
                <p>Colombo, Sri Lanka<br />By appointment only.</p>
              </div>
            </article>
          </div>
          <ContactForm />
        </div>
      </section>
    </div>
  );
}
