import { z } from "zod";
import { activeApiUser } from "@/lib/api-user";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { roleAllowed } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { subsidyPerPerson, subsidyTotal } from "@/lib/subsidy";

const schema = z
  .object({
    partyType: z.enum(["school", "teacher", "student"]),
    partyName: z.string().trim().min(1).max(120),
    craft: z.string().trim().max(120).optional(),
    level: z.enum(["junior", "middle", "senior", "pass"]),
    headcount: z.number().int().min(1).max(10000),
    isShortage: z.boolean(),
    employmentTargetMet: z.boolean(),
    passCertCents: z.number().int().min(30000).max(100000).optional(),
  })
  .strict();

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !roleAllowed(user.role, "admin"))
    return jsonResponse(fail("无权限", ApiErrorCode.FORBIDDEN), 403);
  const items = await db.subsidyRecord.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  return jsonResponse(
    ok({
      items: items.map((item) => ({ ...item, totalCents: item.amountCents * item.headcount })),
    }),
  );
}

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user || !roleAllowed(user.role, "admin"))
    return jsonResponse(fail("无权限", ApiErrorCode.FORBIDDEN), 403);
  const result = schema.safeParse(await req.json().catch(() => null));
  if (!result.success) return jsonResponse(fail("补贴参数无效"), 400);
  const input = result.data;
  const totalCents = subsidyTotal(input);
  const item = await db.subsidyRecord.create({
    data: {
      partyType: input.partyType,
      partyName: input.partyName,
      craft: input.craft,
      level: input.level,
      headcount: input.headcount,
      amountCents: subsidyPerPerson(input),
    },
  });
  return jsonResponse(ok({ ...item, totalCents }), 201);
}
