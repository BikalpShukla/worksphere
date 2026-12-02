import { notFound } from "next/navigation";
import { z } from "zod";
import { ProjectDetails } from "@/features/projects/ProjectDetails";
export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  if (!z.uuid().safeParse(projectId).success) {
    notFound();
  }
  return <ProjectDetails projectId={projectId} workspace="organization" />;
}
