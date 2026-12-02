import { z } from "zod";
import { activeApiUser } from "@/lib/api-user";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { db } from "@/lib/db";
import { maxCents } from "@/lib/order-flow";
import { ORDER_SERVICE_TYPES, splitOrder } from "@/lib/settlement";
import { verifiedAgent, verifiedMember } from "@/lib/workbench-access";
import { rateLimit } from "@/lib/rate-limit";

const inputSchema = z
  .object({
    influencerId: z.string().min(1).max(100),
    serviceType: z.enum(ORDER_SERVICE_TYPES),
    totalCents: z.number().int().min(1).max(maxCents),
  })
  .strict();

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("请先登录", ApiErrorCode.UNAUTHORIZED), 401);
  const agent =
    user.role === "agent_admin" &&
    !!(await db.user.findFirst({ where: { id: user.id, ...verifiedAgent }, select: { id: true } }));
  if (!agent && !(await verifiedMember(user, "merchant")))
    return jsonResponse(fail("无下单权限", ApiErrorCode.FORBIDDEN), 403);
  if (!rateLimit("order:" + user.id, 20, 60000))
    return jsonResponse(fail("操作过于频繁", ApiErrorCode.RATE_LIMITED), 429);
  const input = inputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return jsonResponse(fail("订单参数无效"), 400);
  const { influencerId, serviceType, totalCents } = input.data;
  const target = await db.influencer.findFirst({
    where: {
      id: influencerId,
      status: "published",
      amateur: false,
      user: {
        is: {
          status: "active",
          memberType: "creator",
          verification: {
            is: { status: "approved", memberType: "creator", studentId: { not: null } },
          },
          creatorContracts: { some: { status: "SIGNED", application: { status: "approved" } } },
        },
      },
    },
    select: { id: true },
  });
  if (!target) return jsonResponse(fail("该达人暂不可接单", ApiErrorCode.NOT_FOUND), 404);
  const order = await db.order.create({
    data: {
      merchantId: user.id,
      influencerId,
      serviceType,
      source: agent ? "agent" : "direct",
      ...splitOrder(totalCents),
    },
    select: { id: true, status: true },
  });
  return jsonResponse(ok(order), 201);
}
