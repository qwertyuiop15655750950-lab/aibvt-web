import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { getInfluencer } from "@/lib/public-api";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const row = await getInfluencer(id);
    return row ? publicJson(ok(row)) : jsonResponse(fail("达人不存在或不可见", ApiErrorCode.NOT_FOUND), 404);
  } catch {
    return jsonResponse(fail("达人资料加载失败，请重试", ApiErrorCode.INTERNAL), 503);
  }
}
