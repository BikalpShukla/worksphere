// ==========================================
// Refresh Token Types
// ==========================================

export interface RefreshTokenResult {
  readonly refreshToken: string;

  readonly tokenHash: string;

  readonly expiresAt: Date;
}

export interface RefreshTokenSessionResult
  extends RefreshTokenResult {
  readonly familyId: string;
}