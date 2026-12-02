export function notificationEmail(
  title: string,
  message: string
) {
  return {
    subject: title,
    text: [
      "WorkSphere Notification",
      "",
      message,
      "",
      "Sign in to WorkSphere for more details.",
      "",
      "WorkSphere Team",
    ].join("\n"),
  };
}
export function invitationEmail(
  organizationName: string,
  acceptanceUrl: string
) {
  return {
    subject: "You have been invited to WorkSphere",
    text: [
      `You have been invited to join ${organizationName}.`,
      "",
      "Accept your invitation using the following link:",
      acceptanceUrl,
      "",
      "This invitation is personal and may expire.",
      "Do not share this link with anyone.",
      "",
      "WorkSphere Team",
    ].join("\n"),
  };
}
