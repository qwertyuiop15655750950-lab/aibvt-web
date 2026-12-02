import { z } from "zod";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { MAX_SIGNATURE_BASE64, signaturePng } from "@/lib/contract-signature";
import {
  contractClientMeta,
  contractSmsPurpose,
  contractView,
  pendingContract,
  signCreatorContract,
} from "@/lib/creator-contracts";
import { db } from "@/lib/db";
import { sendSmsCode } from "@/lib/sms";

export const dynamic = "force-dynamic";

const fields = { id: z.string().regex(/^[a-z0-9]{1,40}$/), version: z.string().min(1).max(40) };
const schema = z.discriminatedUnion("action", [
  z.object({ ...fields, action: z.literal("send_sms") }).strict(),
  z
    .object({
      ...fields,
      action: z.literal("sign"),
      agreed: z.literal(true),
      code: z.string().regex(/^\d{6}$/),
      signature: z.string().min(1).max(MAX_SIGNATURE_BASE64),
    })
    .strict(),
]);

export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const row = await db.creatorContract.findFirst({ where: { id, userId: user.id } });
    return row
      ? jsonResponse(ok(contractView(row)))
      : jsonResponse(fail("协议不存在", ApiErrorCode.NOT_FOUND), 404);
  }
  const items = await db.creatorContract.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: { id: true, status: true, templateVersion: true, signedAt: true },
  });
  return jsonResponse(ok({ items }));
}

async function readBody(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" || !req.body)
    return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_SIGNATURE_BASE64 + 1024) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  const payload = schema.safeParse(await readBody(req));
  if (!payload.success)
    return jsonResponse(fail("签署资料无效，请确认阅读协议并填写签名与验证码"), 400);
  const input = payload.data;
  const meta = contractClientMeta(req);
  try {
    if (input.action === "send_sms") {
      const pending = await pendingContract(db, user.id, input.id, input.version);
      if (!pending) return jsonResponse(fail("未找到可签署的协议，请刷新确认"), 409);
      const result = await sendSmsCode(pending.phone, meta.ip, contractSmsPurpose(input.id));
      return result.ok
        ? jsonResponse(ok({ testMode: result.testMode }, "已向实名手机号发出验证码"))
        : jsonResponse(
            fail(
              result.error ?? "发送失败",
              result.status === 429 ? ApiErrorCode.RATE_LIMITED : ApiErrorCode.BAD_REQUEST,
            ),
            result.status ?? 400,
          );
    }
    const signature = await signaturePng(input.signature);
    if (!signature) return jsonResponse(fail("请提供有效且非空白的手写签名 PNG"), 400);
    const result = await signCreatorContract(
      user.id,
      input.id,
      input.version,
      input.code,
      signature,
      meta,
    );
    return result.data
      ? jsonResponse(ok(result.data))
      : jsonResponse(fail(result.error), result.status);
  } catch {
    return jsonResponse(fail("协议服务暂不可用，请稍后重试", ApiErrorCode.INTERNAL), 500);
  }
}
