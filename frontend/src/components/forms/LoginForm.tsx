"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import FormField from "@/components/forms/FormField";
import {
  loginSchema,
  type LoginFormData,
} from "@/lib/validations/auth.schema";
import styles from "@/app/(auth)/login/login.module.css";
interface LoginFormProps {
  onSubmit: (data: LoginFormData) => void | Promise<void>;
}
export default function LoginForm({
  onSubmit,
}: LoginFormProps) {
  const [submitError, setSubmitError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });
  const handleLoginSubmit = async (data: LoginFormData) => {
    setSubmitError("");
    try {
      await onSubmit(data);
    } catch {
      setSubmitError(
        "Unable to sign in. Please try again."
      );
    }
  };
  return (
    <form
      onSubmit={handleSubmit(handleLoginSubmit)}
      className={styles.form}
      noValidate
    >
      <FormField
        id="email"
        label="Email Address"
        error={errors.email?.message}
        required
      >
        <div className={styles.inputWrapper}>
          <Mail
            size={19}
            className={styles.inputIcon}
            aria-hidden="true"
          />
          <Input
            id="email"
            type="email"
            placeholder="Enter your email address"
            autoComplete="email"
            className={styles.input}
            error={errors.email?.message}
            aria-describedby={
              errors.email ? "email-error" : undefined
            }
            required
            {...register("email")}
          />
        </div>
      </FormField>
      <FormField
        id="password"
        label="Password"
        error={errors.password?.message}
        required
      >
        <div className={styles.inputWrapper}>
          <Lock
            size={19}
            className={styles.inputIcon}
            aria-hidden="true"
          />
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            autoComplete="current-password"
            className={`${styles.input} ${styles.passwordInput}`}
            error={errors.password?.message}
            aria-describedby={
              errors.password ? "password-error" : undefined
            }
            required
            {...register("password")}
          />
          <button
            type="button"
            className={styles.passwordToggle}
            onClick={() => setShowPassword((value) => !value)}
            aria-label={
              showPassword ? "Hide password" : "Show password"
            }
            aria-controls="password"
          >
            {showPassword ? (
              <EyeOff size={19} aria-hidden="true" />
            ) : (
              <Eye size={19} aria-hidden="true" />
            )}
          </button>
        </div>
      </FormField>
      {submitError && (
        <p
          role="alert"
          className={styles.error}
        >
          {submitError}
        </p>
      )}
      <Button
        type="submit"
        variant="primary"
        isLoading={isSubmitting}
        className={styles.submit}
      >
        Sign in to WorkSphere
        <ArrowRight size={18} aria-hidden="true" />
      </Button>
    </form>
  );
}
