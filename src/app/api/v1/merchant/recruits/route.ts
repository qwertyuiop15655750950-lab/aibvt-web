import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ApiErrorCode, fail, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { createMerchantRecruit } from "@/actions/merchant-recruits";
import { db } from "@/lib/db";
import { privateJson, forbidden, verifiedMember } from "@/lib/workbench-access";

export const dynamic = "force-dynamic";
const count = z.number().int().min(0).max(2147483647);
const input = z
  .object({
    title: z.string().trim().min(1).max(120),
    city: z.string().trim().min(1).max(80),
    place: z.string().trim().min(1).max(160),
    eventAt: z.iso.datetime({ offset: true }),
    content: z.string().trim().max(3000).optional(),
    needCamera: count.optional(),
    needLive: count.optional(),
    needNote: count.optional(),
    needAmateur: count.optional(),
    gotCamera: count.optional(),
    gotLive: count.optional(),
    gotNote: count.optional(),
    gotAmateur: count.optional(),
    feePerPerson: count.nullable().optional(),
    status: z.enum(["open", "closing_soon", "full"]).optional(),
  })
  .strict();

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !(await verifiedMember(user, "merchant"))) return forbidden();
  const items = await db.recruit.findMany({
    where: { ownerId: user.id, isSample: false },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, title: true, city: true, status: true, feePerPerson: true },
  });
  return privateJson(ok({ items }));
}

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (user && !rateLimit(`write:merchant/recruits:${user.id}`, 20, 60_000)) {
    return privateJson(fail("操作过于频繁，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  if (!user) return privateJson(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const agent = user.role === "agent_admin" && user.memberType === "agent";
  if (!(await verifiedMember(user, agent ? "agent" : "merchant"))) return forbidden();
  const body = input.safeParse(await req.json().catch(() => null));
  if (!body.success) return privateJson(fail("请检查招募表单"), 400);
  const r = await createMerchantRecruit(user.id, body.data, agent ? "agent" : "merchant");
  if (r.forbidden) return forbidden();
  if (!r.ok) return privateJson(fail(r.error ?? "发布失败"), 400);
  revalidatePath("/recruits");
  if (r.id) revalidatePath(`/recruits/${r.id}`);
  return privateJson(ok({ id: r.id }, "发布成功"), 201);
}
