import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { getRecruit } from "@/lib/public-api";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const row = await getRecruit(id);
    return row ? publicJson(ok(row)) : jsonResponse(fail("招募不存在", ApiErrorCode.NOT_FOUND), 404);
  } catch {
    return jsonResponse(fail("招募信息加载失败，请重试", ApiErrorCode.INTERNAL), 503);
  }
}
