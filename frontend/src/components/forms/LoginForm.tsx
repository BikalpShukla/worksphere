"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import FormField from "@/components/forms/FormField";

import {
  loginSchema,
  type LoginFormData,
} from "@/lib/validations/auth.schema";

interface LoginFormProps {
  onSubmit: (data: LoginFormData) => void | Promise<void>;
}

export default function LoginForm({
  onSubmit,
}: LoginFormProps) {
  const [submitError, setSubmitError] = useState("");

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
      className="flex flex-col gap-5"
      noValidate
    >
      <FormField
        id="email"
        label="Email Address"
        error={errors.email?.message}
        required
      >
        <Input
          id="email"
          type="email"
          placeholder="Enter your email"
          autoComplete="email"
          error={errors.email?.message}
          aria-describedby={
            errors.email ? "email-error" : undefined
          }
          required
          {...register("email")}
        />
      </FormField>

      <FormField
        id="password"
        label="Password"
        error={errors.password?.message}
        required
      >
        <Input
          id="password"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password?.message}
          aria-describedby={
            errors.password ? "password-error" : undefined
          }
          required
          {...register("password")}
        />
      </FormField>

      {submitError && (
        <p
          role="alert"
          className="rounded-md bg-red-50 p-3 text-sm text-red-600"
        >
          {submitError}
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        isLoading={isSubmitting}
        className="w-full"
      >
        Sign In
      </Button>
    </form>
  );
}