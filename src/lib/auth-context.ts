// 双模鉴权：优先 Authorization: Bearer <JWT>（小程序/App），无 Token 回退 NextAuth Session（Web cookie）。
// JWT 用 Node 原生 crypto 实现（HS256），零第三方依赖；密钥复用 NEXTAUTH_SECRET（或 JWT_SECRET）。
import { createHmac, timingSafeEqual } from "node:crypto";

export type JwtPayload = {
  sub?: string;
  role?: string;
  email?: string;
  [key: string]: unknown;
};

export type AuthContext = { id: string; role: string };
type SessionLike = { user?: { id?: string; role?: string } };

function b64urlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}
function b64urlDecode(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

export function getJwtSecret(): string {
  return process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET || "";
}

/** 签发 HS256 JWT；默认 7 天过期。 */
export function signJwt(payload: JwtPayload, secret: string, ttlSec = 7 * 24 * 3600): string {
  const header = b64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const body = b64urlEncode(JSON.stringify({ ...payload, iat: now, exp: now + ttlSec }));
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

/** 校验 JWT；签名不符 / 结构非法 / 已过期均返回 null。 */
export function verifyJwt(token: string, secret: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expect = createHmac("sha256", secret).update(`${header}.${body}`).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== expect.length || !timingSafeEqual(got, expect)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(body).toString("utf8")) as JwtPayload & { exp?: number };
    if (typeof payload.exp === "number" && Math.floor(Date.now() / 1000) >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

/** 从请求头提取 Bearer token；无 / 非 Bearer 返回 null。 */
export function bearerFromHeaders(headers: Headers): string | null {
  const auth = headers.get("authorization") ?? headers.get("Authorization");
  if (!auth) return null;
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

/**
 * 解析当前请求的鉴权上下文。
 * 1) 有 Bearer → 校验 JWT，取 sub/role；token 非法直接 null（不降级，避免失效 token 被当已登录）。
 * 2) 无 Bearer → 回退 loadSession（默认走 NextAuth 会话，Web 端 cookie）。
 */
export async function getAuthContext(
  headers: Headers,
  loadSession?: () => Promise<SessionLike | null>,
): Promise<AuthContext | null> {
  const secret = getJwtSecret();
  const token = bearerFromHeaders(headers);
  if (token) {
    if (!secret) return null;
    const payload = verifyJwt(token, secret);
    if (payload?.sub) return { id: payload.sub, role: (payload.role as string) ?? "member" };
    return null;
  }
  const loader =
    loadSession ??
    (async () => {
      // 动态引入，避免纯 Node 单测环境加载 next-auth
      const { auth } = await import("@/lib/auth");
      return (await auth()) as SessionLike | null;
    });
  const session = await loader();
  const id = session?.user?.id;
  if (id) return { id, role: session?.user?.role ?? "member" };
  return null;
}
