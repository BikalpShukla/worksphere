import type {
  AuthPublicResponse,
  LogoutResult,
} from "./auth-service.types";

export interface AuthSuccessResponse<T> {
  readonly success: true;
  readonly message: string;
  readonly data: T;
}

export interface AuthErrorResponse {
  readonly success: false;

  readonly error: {
    readonly code: string;
    readonly message: string;
  };
}

export type LoginHttpResponse =
  AuthSuccessResponse<AuthPublicResponse>;

export type RefreshHttpResponse =
  AuthSuccessResponse<AuthPublicResponse>;

export type LogoutHttpResponse =
  AuthSuccessResponse<LogoutResult>;

export type AuthHttpResponse<T> =
  | AuthSuccessResponse<T>
  | AuthErrorResponse;