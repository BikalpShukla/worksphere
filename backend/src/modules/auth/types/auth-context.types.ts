import type {
  AuthenticatedUser,
} from "./auth-service.types";

export interface AuthContext {
  readonly userId: string;

  readonly sessionId: string;

  readonly tokenId: string;

  readonly issuedAt: number;

  readonly expiresAt: number;

  readonly user: AuthenticatedUser;
}