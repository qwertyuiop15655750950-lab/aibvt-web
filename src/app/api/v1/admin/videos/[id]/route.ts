import { streamUploadedVideo } from "@/lib/video-stream";
import { activeApiUser } from "@/lib/api-user";
import { roleAllowed } from "@/lib/auth-helpers";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await activeApiUser(req);
  if (!actor) return new Response(null, { status: 401 });
  if (!roleAllowed(actor.role, "admin")) return new Response(null, { status: 403 });
  const { id } = await context.params;
  return streamUploadedVideo(req, id);
}
