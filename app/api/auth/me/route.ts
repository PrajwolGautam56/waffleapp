import { getSession, isCloudConfigured } from "@/lib/auth";

export async function GET() {
  return Response.json({ configured: isCloudConfigured(), user: await getSession() });
}
