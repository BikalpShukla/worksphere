"use client";
import {
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  Mail,
  MailCheck,
  ArrowRight,
} from "lucide-react";
import {
  requestVerificationSchema,
} from "@/lib/validations/email-verification.schema";
import {
  requestEmailVerification,
  resendEmailVerification,
} from "@/services/email-verification.service";
import { ApiError } from "@/lib/api-client";
const RESEND_COOLDOWN_SECONDS = 60;
const buttonClass =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--ws-primary)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--ws-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50";
function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 429) {
      return "Too many attempts. Please try again later.";
    }
    if (error.statusCode === 503) {
      return "Email verification is temporarily unavailable. Please try again later.";
    }
  }
  return "Unable to process your request. Please try again.";
}
export default function EmailVerificationRequestForm() {
  const [email, setEmail] = useState("");
  const [acceptedEmail, setAcceptedEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [serverError, setServerError] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [deadline, setDeadline] = useState(0);
  const submitting = useRef(false);
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(
        0,
        Math.ceil((deadline - Date.now()) / 1000)
      );
      setRemaining(seconds);
      if (seconds === 0) {
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [deadline]);
  function startCooldown() {
    setRemaining(RESEND_COOLDOWN_SECONDS);
    setDeadline(
      Date.now() + RESEND_COOLDOWN_SECONDS * 1000
    );
  }
  async function handleRequest() {
    if (submitting.current) return;
    setFieldError("");
    setServerError("");
    const result = requestVerificationSchema.safeParse({
      email,
    });
    if (!result.success) {
      setFieldError(
        result.error.issues[0]?.message ??
          "Enter a valid email address"
      );
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      await requestEmailVerification(result.data.email);
      setAcceptedEmail(result.data.email);
      startCooldown();
    } catch (error) {
      setServerError(getErrorMessage(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  async function handleResend() {
    if (
      submitting.current ||
      !acceptedEmail ||
      Date.now() < deadline
    ) {
      return;
    }
    submitting.current = true;
    setPending(true);
    setServerError("");
    setNotice("");
    try {
      await resendEmailVerification(acceptedEmail);
      startCooldown();
      setNotice(
        "If eligible, another verification email will be sent."
      );
    } catch (error) {
      setServerError(getErrorMessage(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  function changeEmail() {
    if (submitting.current) return;
    setAcceptedEmail("");
    setFieldError("");
    setServerError("");
    setNotice("");
    setDeadline(0);
    setRemaining(0);
  }
  if (acceptedEmail) {
    return (
      <section
        aria-labelledby="verification-inbox-heading"
        className="space-y-5"
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--ws-primary-soft)] text-[var(--ws-primary)]">
          <MailCheck size={28} aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h2
            id="verification-inbox-heading"
            className="text-2xl font-bold text-[var(--ws-text)]"
          >
            Check your inbox
          </h2>
          <p
            role="status"
            className="text-sm leading-relaxed text-[var(--ws-text-secondary)]"
          >
            If eligible, a verification email will be sent to
            {" "}
            <strong className="break-all">
              {acceptedEmail}
            </strong>
            .
          </p>
          <p className="text-sm text-[var(--ws-text-secondary)]">
            Open the link to complete your account.
            Verification links expire after 30 minutes.
          </p>
        </div>
        <div className="rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4 text-sm text-[var(--ws-text-secondary)]">
          Did not receive the email? Check your spam or junk
          folder. If you already have an account, try signing in.
        </div>
        {serverError && (
          <p role="alert" className="text-sm text-[var(--ws-danger)]">
            {serverError}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-[var(--ws-text-secondary)]">
            {notice}
          </p>
        )}
        <button
          type="button"
          className={buttonClass}
          disabled={pending || remaining > 0}
          onClick={() => void handleResend()}
        >
          {pending
            ? "Sending..."
            : remaining > 0
              ? `Resend email in ${remaining}s`
              : "Resend verification email"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={changeEmail}
          className="w-full text-sm font-semibold text-[var(--ws-primary)] disabled:opacity-50"
        >
          Change email address
        </button>
        <p className="text-center text-sm text-[var(--ws-text-secondary)]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-[var(--ws-primary)]"
          >
            Sign in
          </Link>
        </p>
      </section>
    );
  }
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void handleRequest();
      }}
    >
      <p className="text-xs font-semibold uppercase tracking-widest text-[var(--ws-primary)]">
        Step 1 of 2
      </p>
      <div className="space-y-2">
        <label
          htmlFor="verification-email"
          className="text-sm font-medium text-[var(--ws-text)]"
        >
          Email address
        </label>
        <div className="relative">
          <Mail
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ws-text-muted)]"
          />
          <input
            id="verification-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            disabled={pending}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={
              fieldError ? "verification-email-error" : undefined
            }
            onChange={(event) => {
              setEmail(event.target.value);
              setFieldError("");
              setServerError("");
            }}
            className="w-full rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] py-3 pl-11! pr-4 text-sm text-[var(--ws-text)] outline-none focus:border-[var(--ws-primary)]"
          />
        </div>
        {fieldError && (
          <p
            id="verification-email-error"
            role="alert"
            className="text-sm text-[var(--ws-danger)]"
          >
            {fieldError}
          </p>
        )}
      </div>
      <p className="text-sm leading-relaxed text-[var(--ws-text-secondary)]">
        Verify your email address before setting your name
        and password.
      </p>
      {serverError && (
        <p role="alert" className="text-sm text-[var(--ws-danger)]">
          {serverError}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={buttonClass}
      >
        {pending ? "Sending..." : "Send verification link"}
        {!pending && (
          <ArrowRight size={16} aria-hidden="true" />
        )}
      </button>
      <p className="text-center text-sm text-[var(--ws-text-secondary)]">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-[var(--ws-primary)]"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
