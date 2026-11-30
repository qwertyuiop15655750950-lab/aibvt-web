import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { listInfluencers } from "@/lib/public-api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const r = await listInfluencers({
    track: sp.get("track") ?? undefined,
    platform: sp.get("platform") ?? undefined,
    city: sp.get("city") ?? undefined,
    q: sp.get("q") ?? undefined,
    page: Number(sp.get("page") ?? 1),
    pageSize: Number(sp.get("pageSize") ?? 20),
  }).catch(() => null);
  return r ? publicJson(ok(r)) : jsonResponse(fail("达人资料加载失败，请重试", ApiErrorCode.INTERNAL), 503);
}
