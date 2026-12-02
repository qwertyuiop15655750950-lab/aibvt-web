import { activeApiUser } from "@/lib/api-user";
import { roleAllowed } from "@/lib/auth-helpers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !roleAllowed(user.role, "admin")) return new Response(null, { status: 403 });
  return new Response(
    [
      "# TYPE aibvt_process_uptime_seconds gauge",
      "aibvt_process_uptime_seconds " + Math.floor(process.uptime()),
      "# TYPE aibvt_process_resident_memory_bytes gauge",
      "aibvt_process_resident_memory_bytes " + process.memoryUsage.rss(),
      "",
    ].join("\n"),
    {
      headers: {
        "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}
