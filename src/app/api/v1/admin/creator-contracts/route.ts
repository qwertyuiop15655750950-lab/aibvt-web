import { privateJson } from "@/lib/workbench-access";
import { z } from "zod";
import { ApiErrorCode, fail, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { roleAllowed } from "@/lib/auth-helpers";
import { getAdminContract, listAdminContracts, voidAndRequestResign } from "@/lib/creator-contracts";

export const dynamic = "force-dynamic";

async function admin(req: Request) {
  const actor = await activeApiUser(req);
  return actor && roleAllowed(actor.role, "admin") ? actor : null;
}

const denied = () => privateJson(fail("无权限", ApiErrorCode.FORBIDDEN), 403);

export async function GET(req: Request) {
  if (!(await admin(req))) return denied();
  const params = new URL(req.url).searchParams;
  const id = params.get("id");
  if (id) {
    const detail = await getAdminContract(id);
    return detail ? privateJson(ok(detail)) : privateJson(fail("协议不存在", ApiErrorCode.NOT_FOUND), 404);
  }
  return privateJson(ok({ items: await listAdminContracts(params.get("q") ?? undefined) }));
}

const patch = z.object({ id: z.string().regex(/^[a-z0-9]{1,40}$/) }).strict();

export async function PATCH(req: Request) {
  const actor = await admin(req);
  if (!actor) return denied();
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return privateJson(fail("请求格式错误"), 400);
  const input = patch.safeParse(await req.json().catch(() => null));
  if (!input.success) return privateJson(fail("协议参数错误"), 400);
  const next = await voidAndRequestResign(input.data.id, actor.id);
  return next
    ? privateJson(ok({ id: next.id }, "已作废并生成待签协议"))
    : privateJson(fail("协议不存在或已作废，请刷新"), 409);
}
