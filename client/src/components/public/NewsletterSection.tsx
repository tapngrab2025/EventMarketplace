import { useRef, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

type Message = { text: string; type: "error" | "success" } | null;

/** "Get early access to event drops" band; signs the email up through /api/subscribers. */
export function NewsletterSection() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<Message>(null);

  const subscribe = useMutation({
    mutationFn: async (value: string) => {
      await apiRequest("POST", "/api/subscribers", { email: value });
    },
    onSuccess: () => {
      setMessage({ text: "You’re on the list. We’ll email you before the next drop.", type: "success" });
      setEmail("");
    },
    onError: (error: Error) => {
      // apiRequest throws "<status>: <body>"
      const alreadySubscribed = /already subscribed/i.test(error.message);
      setMessage({
        text: alreadySubscribed
          ? "You’re already on the list. We’ll email you before the next drop."
          : "We couldn’t sign you up just now. Please try again.",
        type: alreadySubscribed ? "success" : "error",
      });
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const input = inputRef.current;
    const value = email.trim();
    if (!input || !value || !input.checkValidity()) {
      setMessage({ text: "Please enter a valid email address, e.g. name@example.com.", type: "error" });
      input?.focus();
      return;
    }
    subscribe.mutate(value);
  };

  const invalid = message?.type === "error";

  return (
    <section className="newsletter" id="newsletter" aria-labelledby="newsletter-title">
      <div className="tgn-container">
        <div className="newsletter__card">
          <div>
            <h2 className="newsletter__title" id="newsletter-title">Get early access to event drops</h2>
            <p className="newsletter__text">Be the first to hear about flash sales, limited releases and new venues.</p>
          </div>
          <form className="newsletter__form" noValidate onSubmit={onSubmit}>
            <label className="visually-hidden" htmlFor="newsletter-email">Email address</label>
            <input
              ref={inputRef}
              className="newsletter__input"
              id="newsletter-email"
              name="email"
              type="email"
              placeholder="Enter your email"
              autoComplete="email"
              required
              aria-describedby="newsletter-message"
              aria-invalid={invalid || undefined}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (invalid && e.target.checkValidity()) setMessage(null);
              }}
            />
            <button className="btn-tgn btn-tgn--orange" type="submit" disabled={subscribe.isPending}>
              Join Drop
            </button>
            <p
              className={`newsletter__message${message ? ` newsletter__message--${message.type}` : ""}`}
              id="newsletter-message"
              role="status"
              aria-live="polite"
            >
              {message?.text}
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
