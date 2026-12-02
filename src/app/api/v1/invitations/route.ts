import { canInviteAtTier } from "@/lib/member-tier";
import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// 定向邀约（总纲 4.2 / 6.7）：黄V/红V 可发起；不落达人联系方式。
const CONTACT_RE =
  /(?:1\d{10})|(?:[\w.+-]+@[\w.-]+\.[a-z]{2,})|(?:微信|手机号|电话|wechat|weixin)/i;

type TierOwner = { id: string; role: string; agentTier: string | null };

async function canCreate(user: TierOwner): Promise<boolean> {
  if (user.role === "admin" || user.role === "super_admin") return true;
  const member = await db.memberTier.findUnique({
    where: { userId: user.id },
    select: { tier: true },
  });
  const tier = member?.tier ?? user.agentTier;
  return canInviteAtTier(tier);
}

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const [canInvite, items, recruits] = await Promise.all([
    canCreate(user),
    db.invitation.findMany({
      where: { senderId: user.id },
      orderBy: [{ createdAt: "desc" }],
      take: 50,
      select: { id: true, influencerId: true, recruitId: true, status: true, createdAt: true },
    }),
    db.recruit.findMany({
      where: { ownerId: user.id },
      orderBy: [{ createdAt: "desc" }],
      take: 50,
      select: { id: true, title: true, status: true },
    }),
  ]);
  return jsonResponse(ok({ items, recruits, canCreate: canInvite }));
}

const schema = z
  .object({
    influencerId: z.string().trim().min(1).max(100),
    recruitId: z.string().trim().min(1).max(100),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  if (!(await canCreate(user)))
    return jsonResponse(fail("当前会员等级不支持定向邀约", ApiErrorCode.FORBIDDEN), 403);
  if (!rateLimit(`invite:${user.id}`, 30, 60 * 60 * 1000)) {
    return jsonResponse(fail("操作过于频繁，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return jsonResponse(fail("邀约参数无效", ApiErrorCode.BAD_REQUEST), 400);
  const { influencerId, recruitId, note } = input.data;
  if (note && CONTACT_RE.test(note)) {
    return jsonResponse(
      fail("请通过站内沟通，不在邀约中填写联系方式", ApiErrorCode.BAD_REQUEST),
      400,
    );
  }
  const [influencer, recruit] = await Promise.all([
    db.influencer.findFirst({
      where: { id: influencerId, status: "published", amateur: false },
      select: { id: true },
    }),
    db.recruit.findFirst({
      where: { id: recruitId, ownerId: user.id },
      select: { id: true, status: true },
    }),
  ]);
  if (!influencer) return jsonResponse(fail("达人不存在", ApiErrorCode.NOT_FOUND), 404);
  if (!recruit) return jsonResponse(fail("招募不存在或不属于你", ApiErrorCode.NOT_FOUND), 404);
  if (recruit.status === "full")
    return jsonResponse(fail("该招募已招满", ApiErrorCode.BAD_REQUEST), 400);
  const created = await db.invitation.create({
    data: { senderId: user.id, influencerId, recruitId, note: note ?? null, status: "pending" },
    select: { id: true },
  });
  return jsonResponse(ok({ id: created.id }, "邀约已发出"));
}
