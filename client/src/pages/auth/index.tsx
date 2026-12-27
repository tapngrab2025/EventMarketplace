import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import Cookies from "js-cookie";
import type { User } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { apiErrorMessage, EMAIL_RE, Field, PHONE_RE } from "@/components/public/FormField";
import shape from "@/assets/tgn/home/floating-element-2.png";

/**
 * Where to go after logging in: a same-site ?next= path if there is one (checkout sends
 * people here with ?next=/checkout), otherwise the dashboard for the user's role.
 */
export function postLoginHref(role?: string) {
  const next = new URLSearchParams(window.location.search).get("next");
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")) return next;
  if (role === "admin") return "/admin";
  if (role === "vendor") return "/vendor";
  if (role === "organizer") return "/organizer";
  return "/";
}

/** Keeps ?next= when moving between the login and sign-up pages. */
function withNext(path: string) {
  const next = new URLSearchParams(window.location.search).get("next");
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/**
 * Logs in or signs up. The guest cart token goes along so the server can merge the guest
 * cart into the account.
 */
function useAuthRequest(url: "/api/login" | "/api/register") {
  const [, setLocation] = useLocation();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const cartToken = Cookies.get("cart_token");
      const res = await apiRequest("POST", url, { ...body, "X-Cart-Token": cartToken ?? null });
      if (cartToken) Cookies.remove("cart_token");
      return (await res.json()) as User;
    },
    onSuccess: (user) => {
      queryClient.setQueryData(["/api/user"], user);
      queryClient.invalidateQueries({ queryKey: ["/api/user/profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
      setLocation(postLoginHref(user.role));
    },
  });
}

/** Sends a logged-in visitor on, rather than showing them a login form. */
function useRedirectIfLoggedIn() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (user) setLocation(postLoginHref(user.role), { replace: true });
  }, [user, setLocation]);
}

function AuthShell({
  title,
  lead,
  sideTitle,
  sidePoints,
  foot,
  children,
}: {
  title: string;
  lead: string;
  sideTitle: string;
  sidePoints: string[];
  foot: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="tgn">
      <section className="auth" aria-labelledby="page-title">
        <div className="tgn-container">
          <div className="auth__card">
            <div className="auth__main">
              <h1 className="auth__title" id="page-title">{title}</h1>
              <p className="auth__lead">{lead}</p>
              {children}
              <p className="auth__foot">{foot}</p>
            </div>
            <div className="auth__side">
              <h2 className="auth__side-title">{sideTitle}</h2>
              <ul className="check-list check-list--light">
                {sidePoints.map((p) => (
                  <li key={p}><i className="fa-solid fa-check" aria-hidden="true" /> {p}</li>
                ))}
              </ul>
              <img className="auth__shape" src={shape} width={965} height={1024} alt="" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Focuses the first field with an error after a failed submit. */
function focusFirstError(form: HTMLFormElement | null, errors: Record<string, string | undefined>) {
  const first = Object.keys(errors).find((k) => errors[k]);
  if (first) form?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  return !!first;
}

export function LoginPage() {
  useRedirectIfLoggedIn();
  const formRef = useRef<HTMLFormElement>(null);
  const login = useAuthRequest("/api/login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [status, setStatus] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = {
      username: username.trim() ? undefined : "Enter your email address or username.",
      password: password ? undefined : "Please enter your password.",
    };
    setErrors(found);
    if (focusFirstError(formRef.current, found)) return setStatus("");
    setStatus("");
    login.mutate(
      { username: username.trim(), password },
      { onError: (err) => setStatus(apiErrorMessage(err, "We couldn’t log you in. Please try again.")) },
    );
  };

  return (
    <AuthShell
      title="Welcome back"
      lead="Log in to see your orders and pickup passes."
      sideTitle="Your passes, all in one place"
      sidePoints={["See every order", "Open passes at the counter", "Get “order packed” alerts"]}
      foot={<>New here? <Link href={withNext("/register")}>Create an account</Link></>}
    >
      <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
        <Field
          id="l-email"
          name="username"
          label="Email address or username"
          autoComplete="username"
          inputMode="email"
          full
          required
          value={username}
          error={errors.username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <Field
          id="l-pass"
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          full
          required
          value={password}
          error={errors.password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="form-field--full auth__forgot">
          <Link href="/forgot-password">Forgot your password?</Link>
        </p>
        <div className="form-field form-field--full">
          <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={login.isPending}>
            {login.isPending ? "Logging in…" : "Log in"}
          </button>
          <p className="form-status" role="status">{status}</p>
        </div>
      </form>
    </AuthShell>
  );
}

type RegisterFields = { fullName: string; email: string; phone: string; password: string; password2: string; terms: boolean };

function validateRegister(f: RegisterFields) {
  return {
    fullName: f.fullName.trim() ? undefined : "Please enter your full name.",
    email: EMAIL_RE.test(f.email.trim()) ? undefined : "Enter a valid email address, e.g. name@example.com.",
    phone: PHONE_RE.test(f.phone.trim()) ? undefined : "Enter a valid mobile number, e.g. 077 123 4567.",
    password: f.password.length >= 8 ? undefined : "Use at least 8 characters.",
    password2: f.password2 && f.password2 === f.password ? undefined : "The passwords don’t match.",
    terms: f.terms ? undefined : "Please accept the terms to continue.",
  };
}

export function RegisterPage() {
  useRedirectIfLoggedIn();
  const formRef = useRef<HTMLFormElement>(null);
  const register = useAuthRequest("/api/register");
  const [f, setF] = useState<RegisterFields>({ fullName: "", email: "", phone: "", password: "", password2: "", terms: false });
  const [errors, setErrors] = useState<Partial<Record<keyof RegisterFields, string>>>({});
  const [status, setStatus] = useState("");

  const set = <K extends keyof RegisterFields>(key: K, value: RegisterFields[K]) => {
    const next = { ...f, [key]: value };
    setF(next);
    // Once a field has shown an error, re-check it as the visitor types.
    if (errors[key]) setErrors((e) => ({ ...e, [key]: validateRegister(next)[key] }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateRegister(f);
    setErrors(found);
    if (focusFirstError(formRef.current, found)) return setStatus("");
    setStatus("");
    register.mutate(
      { fullName: f.fullName.trim(), email: f.email.trim(), phoneNumber: f.phone.trim(), password: f.password },
      { onError: (err) => setStatus(apiErrorMessage(err, "We couldn’t create your account. Please try again.")) },
    );
  };

  return (
    <AuthShell
      title="Create your account"
      lead="It takes a minute, and your next checkout will be quicker."
      sideTitle="Less queue, more event"
      sidePoints={["Faster checkout", "All your passes in one place", "Early news about event drops"]}
      foot={<>Already have an account? <Link href={withNext("/login")}>Log in</Link></>}
    >
      <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
        <Field id="r-name" name="fullName" label="Full name" autoComplete="name" full required
          value={f.fullName} error={errors.fullName} onChange={(e) => set("fullName", e.target.value)} />
        <Field id="r-email" name="email" label="Email address" type="email" autoComplete="email" full required
          value={f.email} error={errors.email} onChange={(e) => set("email", e.target.value)} />
        <Field id="r-phone" name="phone" label="Mobile number" type="tel" autoComplete="tel" full required
          value={f.phone} error={errors.phone} onChange={(e) => set("phone", e.target.value)} />
        <Field id="r-pass" name="password" label="Password" type="password" autoComplete="new-password" full required
          hint="Use at least 8 characters."
          value={f.password} error={errors.password} onChange={(e) => set("password", e.target.value)} />
        <Field id="r-pass2" name="password2" label="Confirm password" type="password" autoComplete="new-password" full required
          value={f.password2} error={errors.password2} onChange={(e) => set("password2", e.target.value)} />
        <div className="form-field form-field--full">
          <label className="form-check-row" htmlFor="r-terms">
            <input
              className="form-check-row__input"
              type="checkbox"
              id="r-terms"
              name="terms"
              required
              checked={f.terms}
              aria-invalid={!!errors.terms}
              aria-describedby={errors.terms ? "r-terms-error" : undefined}
              onChange={(e) => set("terms", e.target.checked)}
            />{" "}
            <span>
              I agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
            </span>
          </label>
          {errors.terms && <p className="form-field__error" id="r-terms-error">{errors.terms}</p>}
        </div>
        <div className="form-field form-field--full">
          <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={register.isPending}>
            {register.isPending ? "Creating your account…" : "Create account"}
          </button>
          <p className="form-status" role="status">{status}</p>
        </div>
      </form>
    </AuthShell>
  );
}

/**
 * There is no password-reset email on the server yet, so this page sends people to
 * support instead of pretending to send a link.
 */
export function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      lead="Password reset by email isn’t available yet. Contact us from the email address on your account and we’ll help you get back in."
      sideTitle="Need a hand?"
      sidePoints={["Write from your account’s email", "We’ll never ask for your password", "Our support team can help"]}
      foot={<>Remembered it? <Link href="/login">Back to log in</Link></>}
    >
      <div className="form-grid">
        <div className="form-field form-field--full">
          <Link className="btn-tgn btn-tgn--orange btn-tgn--block" href="/contact?topic=account">
            Contact support
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
