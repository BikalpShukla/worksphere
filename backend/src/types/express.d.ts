import type {
  AuthContext,
} from "../modules/auth/types/auth-context.types";

import type {
  TenantContext,
} from "../modules/authorization/types/tenant-context.types";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      tenant?: TenantContext;
    }
  }
}

export {};