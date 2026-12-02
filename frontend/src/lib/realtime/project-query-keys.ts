export const projectQueryKeys = {
  scope: (
    userId: string,
    sessionId: string,
    organizationId: string,
    projectId: string
  ) =>
    [
      "projects",
      userId,
      sessionId,
      organizationId,
      projectId,
    ] as const,
  details: (
    userId: string,
    sessionId: string,
    organizationId: string,
    projectId: string
  ) =>
    [
      ...projectQueryKeys.scope(
        userId,
        sessionId,
        organizationId,
        projectId
      ),
      "details",
    ] as const,
  tasks: (
    userId: string,
    sessionId: string,
    organizationId: string,
    projectId: string
  ) =>
    [
      ...projectQueryKeys.scope(
        userId,
        sessionId,
        organizationId,
        projectId
      ),
      "tasks",
    ] as const,
  analytics: (
    userId: string,
    sessionId: string,
    organizationId: string,
    projectId: string
  ) =>
    [
      ...projectQueryKeys.scope(
        userId,
        sessionId,
        organizationId,
        projectId
      ),
      "analytics",
    ] as const,
};
