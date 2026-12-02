import argon2 from "argon2";

import { PASSWORD_HASH_CONFIG } from "../../../config/password.config";
import { AppError } from "../../../errors/AppError";

// ==========================================
// WorkSphere Password Utility
// ==========================================

// Maximum password size in UTF-8 bytes.
// Prevents unnecessarily large hashing inputs.
export const MAX_PASSWORD_BYTES = 1024;

// ==========================================
// Internal password validation
// ==========================================

function isValidPasswordInput(password: string): boolean {
  return (
    typeof password === "string" &&
    password.length > 0 &&
    Buffer.byteLength(password, "utf8") <= MAX_PASSWORD_BYTES
  );
}

// ==========================================
// 1. Password hashing
// ==========================================

export async function hashPassword(
  password: string
): Promise<string> {
  if (!isValidPasswordInput(password)) {
    throw new AppError(
      "Invalid password input",
      400,
      "INVALID_PASSWORD_INPUT"
    );
  }

  try {
    return await argon2.hash(
      password,
      PASSWORD_HASH_CONFIG
    );
  } catch {
    throw new AppError(
      "Password hashing failed",
      500,
      "PASSWORD_HASHING_FAILED"
    );
  }
}

// ==========================================
// 2. Password verification
// ==========================================

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  if (!isValidPasswordInput(password)) {
    return false;
  }

  if (
    typeof passwordHash !== "string" ||
    !passwordHash.startsWith("$argon2id$")
  ) {
    return false;
  }

  try {
    return await argon2.verify(
      passwordHash,
      password
    );
  } catch {
    throw new AppError(
      "Password verification failed",
      500,
      "PASSWORD_VERIFICATION_FAILED"
    );
  }
}

// ==========================================
// 3. Password rehash detection
// ==========================================

export function needsPasswordRehash(
  passwordHash: string
): boolean {
  if (
    typeof passwordHash !== "string" ||
    !passwordHash.startsWith("$argon2id$")
  ) {
    throw new AppError(
      "Invalid stored password hash",
      500,
      "INVALID_PASSWORD_HASH"
    );
  }

  try {
    return argon2.needsRehash(
      passwordHash,
      PASSWORD_HASH_CONFIG
    );
  } catch {
    throw new AppError(
      "Password rehash detection failed",
      500,
      "PASSWORD_REHASH_CHECK_FAILED"
    );
  }
}