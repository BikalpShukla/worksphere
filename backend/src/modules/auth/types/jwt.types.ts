// ==========================================
// WorkSphere JWT Authentication Types
// ==========================================

// ==========================================
// 1. Access token generation input
// ==========================================

export interface AccessTokenInput {
  readonly userId: string;

  readonly sessionId: string;
}

// ==========================================
// 2. Access token payload
// ==========================================

export interface AccessTokenPayload {
  readonly sub: string;

  readonly sid: string;

  readonly jti: string;

  readonly tokenType: "access";

  readonly iss: string;

  readonly aud: string;

  readonly iat: number;

  readonly exp: number;
}

// ==========================================
// 3. Generated access token result
// ==========================================

export interface AccessTokenResult {
  readonly accessToken: string;

  readonly tokenType: "Bearer";

  readonly expiresIn: number;
}

// ==========================================
// 4. Verified access token identity
// ==========================================

export interface VerifiedAccessToken {
  readonly userId: string;

  readonly sessionId: string;

  readonly tokenId: string;

  readonly issuedAt: number;

  readonly expiresAt: number;
}