import { useState, type InputHTMLAttributes, type ReactNode } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
  full?: boolean;
};

/** A labelled design input (form-field) with optional hint and error message. */
export function Field({ id, label, error, hint, full, type, ...input }: FieldProps) {
  const [shown, setShown] = useState(false);
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const control = (
    <input
      className="form-field__control"
      id={id}
      type={type === "password" && shown ? "text" : type}
      aria-invalid={!!error}
      aria-describedby={describedBy}
      {...input}
    />
  );
  return (
    <div className={`form-field${full ? " form-field--full" : ""}`}>
      <label className="form-field__label" htmlFor={id}>{label}</label>
      {type === "password" ? (
        <span className="form-field__password">
          {control}
          <button
            className="form-field__toggle"
            type="button"
            aria-pressed={shown}
            aria-controls={id}
            onClick={() => setShown((s) => !s)}
          >
            {shown ? "Hide" : "Show"}
          </button>
        </span>
      ) : (
        control
      )}
      {hint && <p className="form-field__hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="form-field__error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[0-9+ ()-]{9,17}$/;

/** apiRequest throws "<status>: <body>"; return the server's message when there is one. */
export function apiErrorMessage(error: Error, fallback: string) {
  const body = error.message.replace(/^\d+:\s*/, "");
  try {
    const parsed = JSON.parse(body);
    return parsed.message || parsed.error || fallback;
  } catch {
    return fallback;
  }
}
