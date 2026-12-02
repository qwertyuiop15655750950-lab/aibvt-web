import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { submitVerification, type VerificationFiles } from "@/actions/verification";
import { ApiErrorCode, fail, jsonResponse, ok } from "@/lib/api-response";
import { activeApiUser } from "@/lib/api-user";
import { deleteVerificationFile, readVerificationFile, sniffImageExt } from "@/lib/uploads";

export const dynamic = "force-dynamic";
const schema = z
  .object({
    memberType: z.enum(["creator", "merchant", "agent"]),
    realName: z.string().trim().min(1).max(100),
    phone: z
      .string()
      .trim()
      .regex(/^1\d{10}$/),
    idCardNo: z
      .string()
      .trim()
      .regex(/^\d{17}[\dXx]$/),
    school: z.string().trim().max(200).optional(),
    studentId: z.string().trim().max(100).optional(),
    businessName: z.string().trim().max(200).optional(),
    businessLicenseNo: z.string().trim().max(100).optional(),
    files: z
      .object({
        license: z.string().optional(),
        studentCard: z.string().optional(),
        idFront: z.string().optional(),
        idBack: z.string().optional(),
      })
      .strict(),
  })
  .strict();

export async function POST(req: Request) {
  const user = await activeApiUser(req);
  if (user && !rateLimit(`write:verification:${user.id}`, 20, 60_000)) {
    return jsonResponse(fail("操作过于频繁，请稍后再试", ApiErrorCode.RATE_LIMITED), 429);
  }
  if (!user) return jsonResponse(fail("未登录", ApiErrorCode.UNAUTHORIZED), 401);
  if (
    process.env.NODE_ENV === "production" &&
    (!process.env.ID_CARD_ENCRYPTION_KEY || !process.env.ID_CARD_HASH_SALT)
  ) {
    return jsonResponse(fail("实名服务未配置", ApiErrorCode.INTERNAL), 500);
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonResponse(fail("实名资料格式错误", ApiErrorCode.BAD_REQUEST), 400);
  const { memberType, files, ...fields } = parsed.data;
  fields.idCardNo = fields.idCardNo.toUpperCase();
  const uploads: VerificationFiles = {};
  const prefix = `verification/${user.id.replace(/[^A-Za-z0-9_-]/g, "_")}/`;
  for (const key of ["license", "studentCard", "idFront", "idBack"] as const) {
    const rel = files[key];
    if (!rel) continue;
    const name = rel.startsWith(prefix) ? rel.slice(prefix.length) : "";
    if (!new RegExp(`^${key}-[A-Za-z0-9-]+\\.(jpg|png|webp)$`).test(name)) {
      return jsonResponse(fail("证件路径无效", ApiErrorCode.BAD_REQUEST), 400);
    }
    const contents = await readVerificationFile(rel);
    const ext = contents && sniffImageExt(contents);
    if (!contents || !ext)
      return jsonResponse(fail("证件文件不存在或格式无效", ApiErrorCode.BAD_REQUEST), 400);
    uploads[key] = new File([new Uint8Array(contents)], name, {
      type: ext === "jpg" ? "image/jpeg" : `image/${ext}`,
    });
  }
  const result = await submitVerification(user.id, memberType, fields, uploads);
  if (!result.ok)
    return jsonResponse(fail(result.error ?? "提交失败", ApiErrorCode.BAD_REQUEST), 400);
  await Promise.all(
    Object.values(files)
      .filter((p): p is string => !!p)
      .map(deleteVerificationFile),
  );
  return jsonResponse(ok({ status: "pending" }, "提交成功"));
}
