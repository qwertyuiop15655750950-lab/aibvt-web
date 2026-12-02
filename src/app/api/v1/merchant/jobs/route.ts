import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { activeApiUser } from "@/lib/api-user";
import { ApiErrorCode, fail, ok } from "@/lib/api-response";
import { hasMoneyClaim } from "@/lib/content-guard";
import { db } from "@/lib/db";
import { privateJson, forbidden, verifiedMember } from "@/lib/workbench-access";

export const dynamic = "force-dynamic";
const publicText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !hasMoneyClaim(text));
const pay = z.number().int().min(0).max(2147483647).nullable().optional();
const input = z
  .object({
    title: publicText(120),
    category: z.enum(["yunying", "neirong", "xiaoyuan"]),
    headcount: z.number().int().min(1).max(2147483647),
    location: publicText(120),
    requirements: publicText(2500),
    applyMethod: publicText(500),
    hourlyPay: pay,
    monthlyPay: pay,
  })
  .strict();

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !(await verifiedMember(user, "merchant"))) return forbidden();
  const items = await db.job.findMany({
    where: { ownerId: user.id, isSample: false },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      status: true,
      reviewStatus: true,
      reviewNote: true,
      hourlyPay: true,
      monthlyPay: true,
    },
  });
  return privateJson(ok({ items }));
}

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (user && !rateLimit(`write:merchant/jobs:${user.id}`, 20, 60_000)) {
    return privateJson(fail("操作过于频繁，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  if (!user || !(await verifiedMember(user, "merchant"))) return forbidden();
  const form = input.safeParse(await req.json().catch(() => null));
  if (!form.success) return privateJson(fail("请完整填写岗位信息，金额勿写入正文"), 400);
  const row = await db.job.create({
    data: { ...form.data, ownerId: user.id, reviewStatus: "pending" },
  });
  return privateJson(ok({ id: row.id, reviewStatus: row.reviewStatus }), 201);
}
