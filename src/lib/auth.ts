import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { normalizeEmail, roleAllowed, verifyPassword } from "@/lib/auth-helpers";
import { verifySmsCode } from "@/lib/sms";
import { smsAccount } from "@/lib/account";
import { redactIdCards } from "@/lib/crypto-id";

// 固定假哈希（随机串的 bcrypt/12 结果，非任何真实口令），仅用于登录时序哑比对。
const DUMMY_HASH = "$2b$12$ZHLqxCnU/CMK39XkakmbLuAseOTK4SeOfnrsOwbglHzPTjgNe0iX.";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/auth/signin" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const email = normalizeEmail(String(credentials?.email ?? ""));
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;
        const user = await db.user.findUnique({ where: { email } });
        if (!user || user.status !== "active") {
          // 哑比对：用户不存在时也跑一次 bcrypt，避免响应时延泄露邮箱是否注册（2026-11-17 审查建议）。
          await verifyPassword(password, DUMMY_HASH);
          return null;
        }
        // 该账号无密码（手机验证码 / 微信一键登录注册），不支持邮箱密码登录。
        if (!user.passwordHash) {
          await verifyPassword(password, DUMMY_HASH);
          return null;
        }
        const ok = await verifyPassword(password, user.passwordHash);
        if (!ok) return null;
        return {
          id: user.id,
          email: user.email,
          name: redactIdCards(user.nickname) ?? user.email,
          role: user.role,
        } as never;
      },
    }),
    // 手机号验证码登录：与小程序共用同一张 User 表与同一份验证码记录，
    // 网页注册时已写入 phone，因此两端账号天然打通（2026-11-19）。
    Credentials({
      id: "sms",
      name: "sms",
      credentials: { phone: {}, code: {} },
      async authorize(credentials) {
        const phone = String(credentials?.phone ?? "").trim();
        const code = String(credentials?.code ?? "").trim();
        if (!/^1\d{10}$/.test(phone) || !/^\d{6}$/.test(code)) return null;
        const v = await verifySmsCode(phone, code);
        if (!v.ok) return null;
        const user = await smsAccount(phone);
        if (user.status !== "active") return null;
        return {
          id: user.id,
          email: user.email,
          name: redactIdCards(user.nickname) ?? phone,
          role: user.role,
        } as never;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.role = (user as { role?: string }).role ?? "member";
      return token;
    },
    async session({ session, token }) {
      (session.user as { role?: string }).role = (token.role as string) ?? "member";
      (session.user as { id?: string }).id = token.sub ?? "";
      return session;
    },
  },
});

export async function currentUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function requireRole(
  role: "admin" | "super_admin",
): Promise<{ id: string; role: string }> {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect("/auth/signin");
  // P1-8：不只读 JWT——每次查库校验 status 与最新 role，停用/降权立即生效。
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== "active" || !roleAllowed(user.role, role)) redirect("/auth/signin");
  return { id: user.id, role: user.role };
}
