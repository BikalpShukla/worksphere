"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import {
  completeVerificationSchema,
} from "@/lib/validations/email-verification.schema";
import {
  completeEmailVerification,
} from "@/services/email-verification.service";
import { ApiError } from "@/lib/api-client";
interface Props {
  token: string;
}
type Field = "name" | "password" | "confirmPassword";
const fieldClass =
  "w-full rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-3 text-sm text-[var(--ws-text)] outline-none focus:border-[var(--ws-primary)]";
const buttonClass =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--ws-primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--ws-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50";
export default function CompleteVerificationForm({
  token,
}: Props) {
  const [values, setValues] = useState({
    name: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<
    Partial<Record<Field, string>>
  >({});
  const [serverError, setServerError] = useState("");
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const submitting = useRef(false);
  function updateField(field: Field, value: string) {
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }));
    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));
    setServerError("");
  }
  async function handleSubmit() {
    if (submitting.current || completed || invalidLink) {
      return;
    }
    setErrors({});
    setServerError("");
    const result = completeVerificationSchema.safeParse(values);
    if (!result.success) {
      const nextErrors: Partial<Record<Field, string>> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (
          field === "name" ||
          field === "password" ||
          field === "confirmPassword"
        ) {
          nextErrors[field] ??= issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      await completeEmailVerification({
        token,
        name: result.data.name,
        password: result.data.password,
      });
      setValues({
        name: "",
        password: "",
        confirmPassword: "",
      });
      setCompleted(true);
    } catch (error) {
      if (
        error instanceof ApiError &&
        (
          error.code === "INVALID_EMAIL_VERIFICATION_TOKEN" ||
          error.code === "EMAIL_VERIFICATION_FAILED"
        )
      ) {
        setInvalidLink(true);
        setValues({
          name: "",
          password: "",
          confirmPassword: "",
        });
      } else if (
        error instanceof ApiError &&
        error.statusCode === 429
      ) {
        setServerError(
          "Too many attempts. Please try again later."
        );
      } else {
        setServerError(
          "Unable to complete your account. Please try again."
        );
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  if (completed) {
    return (
      <section className="space-y-5">
        <CheckCircle2
          size={48}
          className="text-[var(--ws-success)]"
          aria-hidden="true"
        />
        <h2
          role="status"
          className="text-2xl font-bold text-[var(--ws-text)]"
        >
          Account created successfully
        </h2>
        <p className="text-sm text-[var(--ws-text-secondary)]">
          Your email has been verified. You can now sign in
          to WorkSphere.
        </p>
        <Link href="/login" className={buttonClass}>
          Continue to sign in
        </Link>
      </section>
    );
  }
  if (invalidLink) {
    return (
      <section className="space-y-5">
        <h2
          role="alert"
          className="text-xl font-bold text-[var(--ws-danger)]"
        >
          Invalid or expired verification link
        </h2>
        <p className="text-sm text-[var(--ws-text-secondary)]">
          This link may have expired or already been used.
          Request a new link or sign in if your account
          has already been created.
        </p>
        <Link href="/register" className={buttonClass}>
          Request a new verification link
        </Link>
        <Link
          href="/login"
          className="block text-center text-sm font-semibold text-[var(--ws-primary)]"
        >
          Sign in
        </Link>
      </section>
    );
  }
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
    >
      <p className="text-xs font-semibold uppercase tracking-widest text-[var(--ws-primary)]">
        Step 2 of 2
      </p>
      <div className="space-y-2">
        <label
          htmlFor="verify-name"
          className="text-sm font-medium text-[var(--ws-text)]"
        >
          Full name
        </label>
        <input
          id="verify-name"
          name="name"
          autoComplete="name"
          value={values.name}
          disabled={pending}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={
            errors.name ? "verify-name-error" : undefined
          }
          onChange={(event) =>
            updateField("name", event.target.value)
          }
          className={fieldClass}
          placeholder="Enter your full name"
        />
        {errors.name && (
          <p
            id="verify-name-error"
            role="alert"
            className="text-sm text-[var(--ws-danger)]"
          >
            {errors.name}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <label
          htmlFor="verify-password"
          className="text-sm font-medium text-[var(--ws-text)]"
        >
          Password
        </label>
        <div className="relative">
          <input
            id="verify-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={values.password}
            disabled={pending}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password
                ? "verify-password-hint verify-password-error"
                : "verify-password-hint"
            }
            onChange={(event) =>
              updateField("password", event.target.value)
            }
            className={`${fieldClass} pr-12`}
          />
          <button
            type="button"
            aria-label={
              showPassword ? "Hide password" : "Show password"
            }
            onClick={() => setShowPassword((value) => !value)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--ws-text-secondary)]"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <p
          id="verify-password-hint"
          className="text-xs text-[var(--ws-text-secondary)]"
        >
          Use at least 15 characters.
        </p>
        {errors.password && (
          <p
            id="verify-password-error"
            role="alert"
            className="text-sm text-[var(--ws-danger)]"
          >
            {errors.password}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <label
          htmlFor="verify-confirm-password"
          className="text-sm font-medium text-[var(--ws-text)]"
        >
          Confirm password
        </label>
        <div className="relative">
          <input
            id="verify-confirm-password"
            name="confirmPassword"
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            value={values.confirmPassword}
            disabled={pending}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword
                ? "verify-confirm-error"
                : undefined
            }
            onChange={(event) =>
              updateField("confirmPassword", event.target.value)
            }
            className={`${fieldClass} pr-12`}
          />
          <button
            type="button"
            aria-label={
              showConfirm
                ? "Hide confirmation password"
                : "Show confirmation password"
            }
            onClick={() => setShowConfirm((value) => !value)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--ws-text-secondary)]"
          >
            {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {errors.confirmPassword && (
          <p
            id="verify-confirm-error"
            role="alert"
            className="text-sm text-[var(--ws-danger)]"
          >
            {errors.confirmPassword}
          </p>
        )}
      </div>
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
        <ShieldCheck size={18} aria-hidden="true" />
        {pending ? "Creating account..." : "Create account"}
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
