import { createHash } from "node:crypto";
import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";
import { redactIdCards } from "@/lib/crypto-id";

export const dynamic = "force-dynamic";
const unauthorized = () => jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
const retry = () => jsonResponse(fail("消息同步失败，请重试", ApiErrorCode.INTERNAL), 503);
const versionOf = (...fields: unknown[]) =>
  createHash("sha256").update(JSON.stringify(fields)).digest("hex");
const messageKey = z
  .object({
    messageId: z.string().regex(/^(verification|application):[\w-]{1,100}$/),
    version: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
const verificationSelect = {
  id: true,
  memberType: true,
  status: true,
  note: true,
  updatedAt: true,
} as const;
const applicationSelect = {
  id: true,
  city: true,
  track: true,
  status: true,
  reviewNote: true,
} as const;

function verificationMessage(row: { id: string; updatedAt: Date }) {
  return { messageId: "verification:" + row.id, version: versionOf(row.updatedAt) };
}
function applicationMessage(row: { id: string; status: string; reviewNote: string | null }) {
  return { messageId: "application:" + row.id, version: versionOf(row.status, row.reviewNote) };
}

export async function GET(req: Request) {
  try {
    const user = await activeApiUser(req);
    if (!user) return unauthorized();
    const [verification, applications, reads] = await Promise.all([
      db.verification.findUnique({ where: { userId: user.id }, select: verificationSelect }),
      db.application.findMany({
        where: { userId: user.id },
        select: applicationSelect,
        orderBy: { createdAt: "desc" },
      }),
      db.messageRead.findMany({
        where: { userId: user.id },
        select: { messageId: true, version: true },
      }),
    ]);
    const readKeys = new Set(reads.map((row) => row.messageId + ":" + row.version));
    const marker = (key: { messageId: string; version: string }) => ({
      ...key,
      read: readKeys.has(key.messageId + ":" + key.version),
    });
    return jsonResponse(
      ok({
        verification: verification && {
          ...verification,
          note: redactIdCards(verification.note),
          ...marker(verificationMessage(verification)),
        },
        applications: applications.map((row) => ({
          ...row,
          city: redactIdCards(row.city),
          reviewNote: redactIdCards(row.reviewNote),
          ...marker(applicationMessage(row)),
        })),
      }),
    );
  } catch {
    return retry();
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await activeApiUser(req);
    if (!user) return unauthorized();
    const parsed = messageKey.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonResponse(fail("消息参数无效"), 400);
    const [type, id] = parsed.data.messageId.split(":");
    const where = { id, userId: user.id };
    const current =
      type === "verification"
        ? await db.verification
            .findFirst({ where, select: verificationSelect })
            .then((row) => row && verificationMessage(row))
        : await db.application
            .findFirst({ where, select: applicationSelect })
            .then((row) => row && applicationMessage(row));
    if (!current || current.version !== parsed.data.version) {
      return jsonResponse(fail("消息不存在或状态已更新，请重新加载", ApiErrorCode.NOT_FOUND), 404);
    }
    await db.messageRead.createMany({
      data: { userId: user.id, ...current },
      skipDuplicates: true,
    });
    return jsonResponse(ok({ read: true }));
  } catch {
    return retry();
  }
}
