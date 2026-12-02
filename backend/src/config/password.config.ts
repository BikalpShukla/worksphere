import argon2 from "argon2";

// ==========================================
// WorkSphere Password Hashing Configuration
// ==========================================

export const PASSWORD_HASH_CONFIG = Object.freeze({
  type: argon2.argon2id,

  // Argon2 version 1.3
  version: 0x13,

  // 19 MiB of memory
  memoryCost: 19456,

  // Number of hashing iterations
  timeCost: 2,

  // Number of parallel computation lanes
  parallelism: 1,

  // Hash output length in bytes
  hashLength: 32,
});