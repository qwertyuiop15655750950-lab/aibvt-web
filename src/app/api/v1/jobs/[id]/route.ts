import { ApiErrorCode, fail, jsonResponse, ok, publicJson } from "@/lib/api-response";
import { getJob } from "@/lib/public-api";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const row = await getJob(id);
    return row ? publicJson(ok(row)) : jsonResponse(fail("岗位不存在或已下架", ApiErrorCode.NOT_FOUND), 404);
  } catch {
    return jsonResponse(fail("招聘信息加载失败，请重试", ApiErrorCode.INTERNAL), 503);
  }
}
