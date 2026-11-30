import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { listRecruits } from "@/lib/public-api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const r = await listRecruits({
    page: Number(sp.get("page") ?? 1),
    pageSize: Number(sp.get("pageSize") ?? 20),
  }).catch(() => null);
  return r ? publicJson(ok(r)) : jsonResponse(fail("招募信息加载失败，请重试", ApiErrorCode.INTERNAL), 503);
}
