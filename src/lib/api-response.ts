// 统一 API 响应体：小程序 / App 走 /api/v1/*，一律返回 { code, message, data }。
// code === 0 表示成功；非 0 为业务错误码。HTTP 状态码另行由调用方决定，
// 但响应体结构必须稳定，便于三端统一解析。
import { maskStoredIdCard, redactIdCards } from "./crypto-id";
import { publicContent } from "./content-guard";

export type ApiResponse<T> = {
  code: number;
  message: string;
  data: T;
};

/** 通用业务错误码（按语义预留，逐步细分）。 */
export const ApiErrorCode = {
  OK: 0,
  BAD_REQUEST: 40000,
  UNAUTHORIZED: 40100,
  FORBIDDEN: 40300,
  NOT_FOUND: 40400,
  RATE_LIMITED: 42900,
  INTERNAL: 50000,
} as const;

export function ok<T>(data: T, message = "ok"): ApiResponse<T> {
  return { code: ApiErrorCode.OK, message, data };
}

export function fail(message: string, code: number = ApiErrorCode.BAD_REQUEST): ApiResponse<null> {
  return { code, message, data: null };
}

/** 把任意响应体序列化为 Next.js Route Handler 可返回的 JSON（Content-Type 由 Next 自动设）。 */
export function jsonResponse<T>(body: ApiResponse<T>, status = 200): Response {
  const json = JSON.stringify(body, (field, value: unknown) => {
    if (/^idCardHash$/i.test(field)) return undefined;
    if (typeof value !== "string") return value;
    if (/^(?:idCardNo|maskedIdCard)$/i.test(field)) return maskStoredIdCard(value);
    // 不改签名校验依赖的 token/哈希、下载地址、资源标识和时间戳。
    return /(?:^id$|Id$|Ids$|ISO$|At$|url$|hash$|token$|^path$|^key$)/i.test(field) ? value : redactIdCards(value);
  });
  return new Response(json, { status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" } });
}

export function publicJson<T>(body: ApiResponse<T>): Response {
  return jsonResponse({ ...body, data: publicContent(body.data) });
}
