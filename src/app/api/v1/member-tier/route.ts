import { z } from "zod";
import { activeApiUser } from "@/lib/api-user";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { roleAllowed } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { agentTier } from "@/lib/member-tier";
import { verifiedAgent } from "@/lib/workbench-access";

const schema = z
  .object({ userId: z.string().min(1).max(100), tier: z.enum(["blue", "yellow", "red"]) })
  .strict();

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("请先登录", ApiErrorCode.UNAUTHORIZED), 401);
  const item = await db.memberTier.findUnique({
    where: { userId: user.id },
    select: { tier: true },
  });
  const tier = item?.tier ?? user.agentTier;
  return jsonResponse(ok({ tier, benefits: tier ? agentTier(tier).benefits : [] }));
}

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !roleAllowed(user.role, "admin"))
    return jsonResponse(fail("无权限", ApiErrorCode.FORBIDDEN), 403);
  const result = schema.safeParse(await req.json().catch(() => null));
  if (!result.success) return jsonResponse(fail("会员参数无效"), 400);
  const { userId, tier } = result.data;
  const target = await db.user.findFirst({
    where: { id: userId, ...verifiedAgent },
    select: { id: true },
  });
  if (!target)
    return jsonResponse(fail("仅可为通过核实的代理开通等级", ApiErrorCode.NOT_FOUND), 404);
  const pricing = agentTier(tier);
  const item = await db.memberTier.upsert({
    where: { userId },
    create: {
      userId,
      tier,
      depositCents: pricing.depositCents,
      annualFeeCents: pricing.annualFeeCents,
    },
    update: { tier, depositCents: pricing.depositCents, annualFeeCents: pricing.annualFeeCents },
    select: { tier: true },
  });
  return jsonResponse(ok(item));
}
