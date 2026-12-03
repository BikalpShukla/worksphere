export function emailVerificationTemplate(
  verificationUrl: string
) {
  return {
    subject: "Verify your WorkSphere email address",
    text: [
      "Welcome to WorkSphere!",
      "",
      "Verify your email address using the following link:",
      verificationUrl,
      "",
      "This link expires in 30 minutes.",
      "Do not share this link with anyone.",
      "",
      "If you did not request this email, ignore it.",
      "",
      "WorkSphere Team",
    ].join("\n"),
  };
}
