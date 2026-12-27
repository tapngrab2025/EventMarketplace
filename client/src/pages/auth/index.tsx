import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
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

export function ForgotPasswordPage() {
  useRedirectIfLoggedIn();
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState("");
  const request = useMutation({
    mutationFn: async (value: string) => (await apiRequest("POST", "/api/password-reset", { email: value })).json(),
    onError: (err: Error) => setStatus(apiErrorMessage(err, "We couldn’t send the link. Please try again.")),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = EMAIL_RE.test(email.trim()) ? undefined : "Enter a valid email address, e.g. name@example.com.";
    setError(found);
    if (focusFirstError(formRef.current, { email: found })) return setStatus("");
    setStatus("");
    request.mutate(email.trim());
  };

  return (
    <AuthShell
      title="Forgot your password?"
      lead="Enter the email address on your account and we’ll send you a link to choose a new password."
      sideTitle="Back in a minute"
      sidePoints={["The link works for one hour", "It can only be used once", "We’ll never ask for your password"]}
      foot={<>Remembered it? <Link href="/login">Back to log in</Link></>}
    >
      {request.isSuccess ? (
        <div className="tgn-sent" role="status" tabIndex={-1} ref={(el) => el?.focus()}>
          <span className="feature-card__icon"><i className="fa-solid fa-envelope" aria-hidden="true" /></span>
          <h2 className="tgn-sent__title">Check your email</h2>
          <p>
            If {email.trim()} has a Tap Grab Now account, we’ve sent a link to reset your password. It may take a
            minute to arrive, so check your spam folder too.
          </p>
          <button className="btn-tgn btn-tgn--outline" type="button" onClick={() => request.reset()}>
            Use a different email
          </button>
        </div>
      ) : (
        <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
          <Field id="f-email" name="email" label="Email address" type="email" autoComplete="email" full required
            value={email} error={error} onChange={(e) => { setEmail(e.target.value); if (error) setError(undefined); }} />
          <div className="form-field form-field--full">
            <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={request.isPending}>
              {request.isPending ? "Sending…" : "Send reset link"}
            </button>
            <p className="form-status" role="status">{status}</p>
          </div>
        </form>
      )}
    </AuthShell>
  );
}

type LinkInfo = {
  purpose: "invite" | "reset";
  email: string;
  role?: "vendor" | "organizer";
  name?: string;
  phone?: string;
  businessName?: string;
  hasAccount?: boolean;
};

/**
 * Reads the one-time token from ?token=, then takes it out of the address bar so it
 * isn't left in history or passed on to other sites, and checks it with the server.
 */
function useLinkToken(purpose: LinkInfo["purpose"]) {
  const [token] = useState(() => new URLSearchParams(window.location.search).get("token") ?? "");
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const check = useQuery<LinkInfo>({
    queryKey: ["account-link", purpose, token],
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
    queryFn: async () => (await apiRequest("POST", "/api/account-links/check", { purpose, token })).json(),
  });
  return { token, info: check.data, loading: !!token && check.isLoading, invalid: !token || check.isError };
}

function LinkProblem({ again }: { again: { href: string; label: string } }) {
  return (
    <div className="tgn-sent" role="status">
      <span className="feature-card__icon"><i className="fa-solid fa-link-slash" aria-hidden="true" /></span>
      <h2 className="tgn-sent__title">This link doesn’t work any more</h2>
      <p>It may have expired, already been used, or been replaced by a newer link. Links only work once.</p>
      <Link className="btn-tgn btn-tgn--orange" href={again.href}>{again.label}</Link>
    </div>
  );
}

/** Signed in after a reset or set-up: store the user and go to their dashboard. */
function useFinishSignIn() {
  const [, setLocation] = useLocation();
  return (user: User) => {
    queryClient.setQueryData(["/api/user"], user);
    queryClient.invalidateQueries({ queryKey: ["/api/user/profile"] });
    queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
    setLocation(postLoginHref(user.role), { replace: true });
  };
}

export function ResetPasswordPage() {
  const { token, info, loading, invalid } = useLinkToken("reset");
  const finish = useFinishSignIn();
  const formRef = useRef<HTMLFormElement>(null);
  const [f, setF] = useState({ password: "", password2: "" });
  const [errors, setErrors] = useState<{ password?: string; password2?: string }>({});
  const [status, setStatus] = useState("");
  const [gone, setGone] = useState(false);
  const save = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/password-reset/confirm", { token, password: f.password })).json() as Promise<User>,
    onSuccess: finish,
    onError: (err: Error) => {
      if (err.message.startsWith("410")) setGone(true);
      setStatus(apiErrorMessage(err, "We couldn’t save your password. Please try again."));
    },
  });

  const validate = (v: typeof f) => ({
    password: v.password.length >= 8 ? undefined : "Use at least 8 characters.",
    password2: v.password2 && v.password2 === v.password ? undefined : "The passwords don’t match.",
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(f);
    setErrors(found);
    if (focusFirstError(formRef.current, found)) return setStatus("");
    setStatus("");
    save.mutate();
  };
  const set = (key: keyof typeof f, value: string) => {
    const next = { ...f, [key]: value };
    setF(next);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: validate(next)[key] }));
  };

  return (
    <AuthShell
      title="Choose a new password"
      lead={info ? `For the account ${info.email}.` : "Set a new password for your account."}
      sideTitle="Keep it safe"
      sidePoints={["Use at least 8 characters", "Don’t reuse a password from another site", "You’ll be logged in afterwards"]}
      foot={<>Remembered it? <Link href="/login">Back to log in</Link></>}
    >
      {loading ? (
        <p className="form-status" role="status">Checking your link…</p>
      ) : invalid || gone ? (
        <LinkProblem again={{ href: "/forgot-password", label: "Send a new link" }} />
      ) : (
        <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
          {/* Lets password managers save the new password against the right account. */}
          <input type="email" name="email" autoComplete="username" value={info?.email ?? ""} readOnly hidden />
          <Field id="rp-pass" name="password" label="New password" type="password" autoComplete="new-password" full required
            hint="Use at least 8 characters."
            value={f.password} error={errors.password} onChange={(e) => set("password", e.target.value)} />
          <Field id="rp-pass2" name="password2" label="Confirm new password" type="password" autoComplete="new-password" full required
            value={f.password2} error={errors.password2} onChange={(e) => set("password2", e.target.value)} />
          <div className="form-field form-field--full">
            <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save password and log in"}
            </button>
            <p className="form-status" role="status">{status}</p>
          </div>
        </form>
      )}
    </AuthShell>
  );
}

type SetUpFields = { fullName: string; phone: string; password: string; password2: string; terms: boolean };

/** From the invite email after a stall application is approved. */
export function SetUpAccountPage() {
  const { token, info, loading, invalid } = useLinkToken("invite");
  const finish = useFinishSignIn();
  const formRef = useRef<HTMLFormElement>(null);
  const [f, setF] = useState<SetUpFields>({ fullName: "", phone: "", password: "", password2: "", terms: false });
  const [errors, setErrors] = useState<Partial<Record<keyof SetUpFields, string>>>({});
  const [status, setStatus] = useState("");
  const [gone, setGone] = useState(false);
  const role = info?.role === "organizer" ? "organiser" : "vendor";

  // Start from what they gave in the application.
  const filled = useRef(false);
  useEffect(() => {
    if (info && !filled.current) {
      filled.current = true;
      setF((v) => ({ ...v, fullName: info.name ?? "", phone: info.phone ?? "" }));
    }
  }, [info]);

  const accept = useMutation({
    mutationFn: async (body: Record<string, unknown>) =>
      (await apiRequest("POST", "/api/account-links/invite", { token, ...body })).json() as Promise<User>,
    onSuccess: finish,
    onError: (err: Error) => {
      if (err.message.startsWith("410")) setGone(true);
      setStatus(apiErrorMessage(err, "We couldn’t set up your account. Please try again."));
    },
  });

  const validate = (v: SetUpFields) => ({
    fullName: v.fullName.trim() ? undefined : "Please enter your full name.",
    phone: PHONE_RE.test(v.phone.trim()) ? undefined : "Enter a valid mobile number, e.g. 077 123 4567.",
    password: v.password.length >= 8 ? undefined : "Use at least 8 characters.",
    password2: v.password2 && v.password2 === v.password ? undefined : "The passwords don’t match.",
    terms: v.terms ? undefined : "Please accept the terms to continue.",
  });
  const set = <K extends keyof SetUpFields>(key: K, value: SetUpFields[K]) => {
    const next = { ...f, [key]: value };
    setF(next);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: validate(next)[key] }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(f);
    setErrors(found);
    if (focusFirstError(formRef.current, found)) return setStatus("");
    setStatus("");
    accept.mutate({ fullName: f.fullName.trim(), phoneNumber: f.phone.trim(), password: f.password });
  };

  return (
    <AuthShell
      title={`Set up your ${role} account`}
      lead={
        info
          ? `Your application${info.businessName ? ` for ${info.businessName}` : ""} has been approved. Choose a password to finish.`
          : "Finish setting up the account for your approved application."
      }
      sideTitle={`Welcome, new ${role}`}
      sidePoints={
        role === "vendor"
          ? ["Add your stall and products", "Take paid orders before the event", "Scan pickup passes at the counter"]
          : ["List your event", "Give every stall a place online", "See orders across your event"]
      }
      foot={<>Already set it up? <Link href="/login">Log in</Link></>}
    >
      {loading ? (
        <p className="form-status" role="status">Checking your link…</p>
      ) : invalid || gone ? (
        <LinkProblem again={{ href: "/contact?topic=vendor", label: "Ask for a new link" }} />
      ) : info?.hasAccount ? (
        <div className="form-grid">
          <p className="form-field--full">
            There’s already a Tap Grab Now account for <strong>{info.email}</strong>. Continue to add {role} access to it;
            your password stays the same.
          </p>
          <div className="form-field form-field--full">
            <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="button" disabled={accept.isPending}
              onClick={() => accept.mutate({})}>
              {accept.isPending ? "Adding access…" : `Add ${role} access and log in`}
            </button>
            <p className="form-status" role="status">{status}</p>
          </div>
        </div>
      ) : (
        <form className="form-grid" noValidate ref={formRef} onSubmit={submit}>
          <Field id="su-email" name="email" label="Email address" type="email" autoComplete="username" full
            value={info?.email ?? ""} readOnly hint="This is the email you applied with." />
          <Field id="su-name" name="fullName" label="Full name" autoComplete="name" full required
            value={f.fullName} error={errors.fullName} onChange={(e) => set("fullName", e.target.value)} />
          <Field id="su-phone" name="phone" label="Mobile number" type="tel" autoComplete="tel" full required
            value={f.phone} error={errors.phone} onChange={(e) => set("phone", e.target.value)} />
          <Field id="su-pass" name="password" label="Password" type="password" autoComplete="new-password" full required
            hint="Use at least 8 characters."
            value={f.password} error={errors.password} onChange={(e) => set("password", e.target.value)} />
          <Field id="su-pass2" name="password2" label="Confirm password" type="password" autoComplete="new-password" full required
            value={f.password2} error={errors.password2} onChange={(e) => set("password2", e.target.value)} />
          <div className="form-field form-field--full">
            <label className="form-check-row" htmlFor="su-terms">
              <input
                className="form-check-row__input"
                type="checkbox"
                id="su-terms"
                name="terms"
                required
                checked={f.terms}
                aria-invalid={!!errors.terms}
                aria-describedby={errors.terms ? "su-terms-error" : undefined}
                onChange={(e) => set("terms", e.target.checked)}
              />{" "}
              <span>
                I agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
              </span>
            </label>
            {errors.terms && <p className="form-field__error" id="su-terms-error">{errors.terms}</p>}
          </div>
          <div className="form-field form-field--full">
            <button className="btn-tgn btn-tgn--orange btn-tgn--block" type="submit" disabled={accept.isPending}>
              {accept.isPending ? "Setting up…" : "Create my account"}
            </button>
            <p className="form-status" role="status">{status}</p>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
