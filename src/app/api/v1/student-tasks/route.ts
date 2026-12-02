import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { db } from "@/lib/db";
import { getUploadDir, sniffImageExt } from "@/lib/uploads";

export const dynamic = "force-dynamic";

// 学生任务（mini-program pages/student-tasks）：可领任务 / 我的交付 / 待结算。
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const [tasks, claims] = await Promise.all([
    db.task.findMany({
      where: { status: "open" },
      orderBy: [{ createdAt: "desc" }],
      take: 100,
      select: { id: true, title: true, type: true, rewardCents: true, deadline: true },
    }),
    db.taskClaim.findMany({
      where: { userId: user.id },
      orderBy: [{ createdAt: "desc" }],
      take: 100,
      select: {
        id: true,
        taskId: true,
        status: true,
        rewardCents: true,
        settlementId: true,
        proofPath: true,
      },
    }),
  ]);
  return jsonResponse(
    ok({
      tasks,
      claims: claims.map((c) => ({
        id: c.id,
        taskId: c.taskId,
        status: c.status,
        reward:
          c.rewardCents > 0 ? { amountCents: c.rewardCents, settlementId: c.settlementId } : null,
      })),
    }),
  );
}

const claimSchema = z
  .object({ action: z.literal("claim"), taskId: z.string().trim().min(1).max(100) })
  .strict();

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const input = claimSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return jsonResponse(fail("领取参数无效", ApiErrorCode.BAD_REQUEST), 400);
  const task = await db.task.findFirst({ where: { id: input.data.taskId, status: "open" } });
  if (!task) return jsonResponse(fail("任务不存在或已关闭", ApiErrorCode.NOT_FOUND), 404);
  const existing = await db.taskClaim.findUnique({
    where: { taskId_userId: { taskId: task.id, userId: user.id } },
  });
  if (existing) return jsonResponse(ok({ id: existing.id }, "已领取"));
  const created = await db.taskClaim.create({
    data: {
      taskId: task.id,
      userId: user.id,
      status: "CLAIMED",
      // 课程作业无收入（总纲 6.3）：只有商单任务落奖励金额。
      rewardCents: task.type === "commercial" ? task.rewardCents : 0,
    },
    select: { id: true },
  });
  return jsonResponse(ok({ id: created.id }, "领取成功"));
}

// PUT：上传交付截图（二进制），header x-task-claim-id 指向领取记录。
export async function PUT(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const claimId = (req.headers.get("x-task-claim-id") ?? "").trim();
  if (!claimId || claimId.length > 100)
    return jsonResponse(fail("缺少交付记录标识", ApiErrorCode.BAD_REQUEST), 400);
  const claim = await db.taskClaim.findFirst({ where: { id: claimId, userId: user.id } });
  if (!claim) return jsonResponse(fail("交付记录不存在", ApiErrorCode.NOT_FOUND), 404);
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > MAX_PROOF_BYTES) {
    return jsonResponse(fail("请上传 5MB 以内的图片截图", ApiErrorCode.BAD_REQUEST), 400);
  }
  const ext = sniffImageExt(buf);
  if (!ext)
    return jsonResponse(
      fail("请上传有效的图片截图（jpg/png/webp）", ApiErrorCode.BAD_REQUEST),
      400,
    );
  const rel = `task-proofs/${claimId}-${Date.now()}.${ext}`;
  const abs = path.join(getUploadDir(), rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  await db.taskClaim.update({
    where: { id: claimId },
    data: { proofPath: rel, status: "SUBMITTED" },
  });
  return jsonResponse(ok({ id: claimId, status: "SUBMITTED" }, "已提交，待审核"));
}
