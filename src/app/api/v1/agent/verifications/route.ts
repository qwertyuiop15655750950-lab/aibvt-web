import { z } from "zod";
import { reviewVerification } from "@/actions/verification";
import { fail, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { verificationRows, verificationFile } from "@/lib/verification-review-view";
import { privateJson, verifiedMember, verificationScope, forbidden } from "@/lib/workbench-access";

export const dynamic = "force-dynamic";

async function reviewer(req: Request) {
  const user = await activeApiUser(req);
  return user?.role === "agent_admin" && await verifiedMember(user, "agent") ? user : null;
}

export async function GET(req: Request) {
  const actor = await reviewer(req);
  if (!actor) return forbidden();
  const params = new URL(req.url).searchParams;
  const id = params.get("id");
  const file = params.get("file");
  const scope = verificationScope(actor);
  if (file) return id ? verificationFile({ ...scope, id }, file) : forbidden();
  const items = await verificationRows(id ? { ...scope, id } : { ...scope, status: "pending" });
  if (id && items.length === 0) return forbidden();
  return privateJson(ok(id ? items[0] : { items }));
}

const schema = z.object({
  id: z.string().min(1).max(100),
  decision: z.enum(["approved", "rejected", "needs_info"]),
  note: z.string().trim().max(500).optional(),
}).strict();

export async function PATCH(req: Request) {
  const actor = await reviewer(req);
  if (!actor) return forbidden();
  // Reject form submissions from other origins when using a Web session cookie.
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return privateJson(fail("请求格式错误"), 400);
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return privateJson(fail("审核参数错误"), 400);
  const result = await reviewVerification(body.data.id, body.data.decision, body.data.note, actor.id);
  if (result.forbidden) return forbidden();
  if (!result.ok) return privateJson(fail(result.error ?? "审核失败"), 400);
  return privateJson(ok({ status: body.data.decision }, "审核完成"));
}
