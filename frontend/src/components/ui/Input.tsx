import type { ComponentPropsWithRef } from "react";

type InputProps = ComponentPropsWithRef<"input"> & {
  error?: string;
};

export default function Input({
  error,
  className = "",
  ...props
}: InputProps) {
  return (
    <input
      {...props}
      aria-invalid={error ? true : props["aria-invalid"]}
      className={`w-full rounded-md border bg-white px-3 py-2
        text-sm text-gray-900
        placeholder:text-gray-400
        focus:outline-none focus:ring-2 focus:ring-blue-500
        disabled:cursor-not-allowed disabled:bg-gray-100
        ${error ? "border-red-500" : "border-gray-300"}
        ${className}`}
    />
  );
}