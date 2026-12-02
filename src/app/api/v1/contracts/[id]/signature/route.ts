import { activeApiUser } from "@/lib/api-user";
import { roleAllowed } from "@/lib/auth-helpers";
import { readSignature } from "@/lib/contract-signature";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await activeApiUser(req);
  if (!actor) return new Response(null, { status: 401 });
  const { id } = await params;
  const row = await db.creatorContract.findFirst({
    where: { id, ...(roleAllowed(actor.role, "admin") ? {} : { userId: actor.id }) },
    select: { signatureUrl: true },
  });
  const image = row?.signatureUrl ? await readSignature(row.signatureUrl) : null;
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
