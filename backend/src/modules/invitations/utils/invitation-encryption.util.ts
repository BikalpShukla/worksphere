import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
function getEncryptionKey(): Buffer {
  const key = process.env.INVITATION_ENCRYPTION_KEY;
  if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) {
    throw new Error("INVALID_INVITATION_ENCRYPTION_KEY");
  }
  return Buffer.from(key, "hex");
}
function getContext(
  organizationId: string,
  invitationId: string
): Buffer {
  return Buffer.from(
    JSON.stringify([organizationId, invitationId]),
    "utf8"
  );
}
export function encryptInvitationToken(
  token: string,
  organizationId: string,
  invitationId: string
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    iv
  );
  cipher.setAAD(
    getContext(organizationId, invitationId)
  );
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    encrypted.toString("hex"),
  ].join(".");
}
export function decryptInvitationToken(
  encryptedToken: string,
  organizationId: string,
  invitationId: string
): string {
  try {
    const [iv, tag, encrypted] =
      encryptedToken.split(".");
    if (
      !iv ||
      !tag ||
      !encrypted ||
      !/^[a-f0-9]{24}$/.test(iv) ||
      !/^[a-f0-9]{32}$/.test(tag) ||
      !/^[a-f0-9]{128}$/.test(encrypted)
    ) {
      throw new Error("INVALID_ENCRYPTED_TOKEN");
    }
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(iv, "hex")
    );
    decipher.setAAD(
      getContext(organizationId, invitationId)
    );
    decipher.setAuthTag(
      Buffer.from(tag, "hex")
    );
    const token = Buffer.concat([
      decipher.update(
        Buffer.from(encrypted, "hex")
      ),
      decipher.final(),
    ]).toString("utf8");
    if (!/^[a-f0-9]{64}$/.test(token)) {
      throw new Error("INVALID_INVITATION_TOKEN");
    }
    return token;
  } catch {
    throw new Error("INVITATION_DECRYPTION_FAILED");
  }
}
