import {
  authorizeTenant,
} from "../../authorization/services/tenant.service";

import {
  authorizeProject,
} from "../../authorization/services/resource.service";

import {
  assertActiveSocketSession,
} from "../middlewares/socket-auth.middleware";

import type {
  VerifiedAccessToken,
} from "../../auth/types/jwt.types";

import type {
  ProjectSubscription,
} from "../types/realtime.types";

export async function authorizeSocketProject(
  identity: VerifiedAccessToken,
  subscription: ProjectSubscription
): Promise<void> {
  await assertActiveSocketSession(identity);

  const tenant = await authorizeTenant(
    identity.userId,
    subscription.organizationId
  );

  await authorizeProject(
    tenant,
    subscription.projectId,
    "read"
  );
}