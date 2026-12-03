import {
  verificationTokenSchema,
} from "@/lib/validations/email-verification.schema";
export function extractVerificationToken(
  fragment: string
): string | null {
  const params = new URLSearchParams(
    fragment.startsWith("#")
      ? fragment.slice(1)
      : fragment
  );
  const tokens = params.getAll("token");
  if (tokens.length !== 1) {
    return null;
  }
  const result = verificationTokenSchema.safeParse(
    tokens[0]
  );
  return result.success ? result.data : null;
}
