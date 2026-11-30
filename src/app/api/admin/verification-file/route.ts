// Protected file serving for verification documents (Task 2).
// Admin / super_admin only. The role is re-checked against the DB on every
// request (like requireRole), so a suspended or demoted user loses access at once.
// Files live under the upload root, never under public/.
import path from "node:path";
import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { roleAllowed } from "@/lib/auth-helpers";
import { readVerificationFile } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const CONTENT_TYPE: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(req: NextRequest) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== "active" || !roleAllowed(user.role, "admin")) {
    return new Response("Forbidden", { status: 403 });
  }
  const file = req.nextUrl.searchParams.get("file");
  if (!file) return new Response("Bad Request", { status: 400 });
  const buf = await readVerificationFile(file);
  if (!buf) return new Response("Not Found", { status: 404 });
  const ext = path.extname(file).toLowerCase();
  // Buffer is not assignable to BodyInit in this TS config; pass a Uint8Array view.
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": CONTENT_TYPE[ext] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    },
  });
}
