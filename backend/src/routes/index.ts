import attachmentRoutes from "../modules/attachments/routes/attachment.routes";
import { Router } from "express";
import healthRoutes from "../modules/health/health.routes";
import authRoutes from "../modules/auth/routes/auth.routes";
import membershipRoutes from "../modules/authorization/routes/membership.routes";
import organizationRoutes from "../modules/organizations/routes/organization.routes";
import teamRoutes from "../modules/teams/routes/team.routes";
import invitationRoutes, {
  invitationAcceptanceRouter,
} from "../modules/invitations/routes/invitation.routes";
import projectRoutes from "../modules/projects/routes/project.routes";
import milestoneRoutes from "../modules/milestones/routes/milestone.routes";
import taskRoutes from "../modules/tasks/routes/task.routes";
import commentRoutes from "../modules/comments/routes/comment.routes";
import {
  projectActivityRouter,
  taskActivityRouter,
} from "../modules/activity/routes/activity.routes";
import notificationRoutes from "../modules/notifications/routes/notification.routes";
import workflowRoutes from "../modules/workflows/routes/workflow.routes";
import analyticsRoutes from "../modules/analytics/routes/analytics.routes";
import auditRoutes from "../modules/audit/routes/audit.routes";
const router = Router();
router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to WorkSphere API",
    version: "v1",
  });
});
router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/auth/memberships", membershipRoutes);
router.use(
  "/organizations/:organizationId/teams",
  teamRoutes
);
router.use(
  "/organizations/:organizationId/invitations",
  invitationRoutes
);
router.use(
  "/invitations",
  invitationAcceptanceRouter
);
router.use(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId/comments",
  commentRoutes
);
router.use(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId/activity",
  taskActivityRouter
);
router.use(
  "/organizations/:organizationId/projects/:projectId/activity",
  projectActivityRouter
);
router.use(
  "/organizations/:organizationId/projects/:projectId/tasks",
  taskRoutes
);
router.use(
  "/organizations/:organizationId/projects/:projectId/milestones",
  milestoneRoutes
);
router.use(
  "/organizations/:organizationId/projects",
  projectRoutes
);
router.use(
  "/organizations/:organizationId/notifications",
  notificationRoutes
);
router.use(
  "/organizations/:organizationId/projects/:projectId/workflows",
  workflowRoutes
);
router.use(
  "/organizations/:organizationId/projects/:projectId/analytics",
  analyticsRoutes
);
router.use(
  "/organizations/:organizationId/audit-logs",
  auditRoutes
);
router.use(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId/attachments",
  attachmentRoutes
);
router.use("/organizations", organizationRoutes);
export default router;
