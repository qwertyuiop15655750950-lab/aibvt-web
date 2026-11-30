// 重置管理员口令：口令走环境变量，不进命令行参数（避免被 ps 看到）。
// 用法：ADMIN_NEW_PASSWORD='xxx' npx tsx scripts/set-admin-password.ts admin@aibvt.com
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_NEW_PASSWORD ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("用法：npx tsx scripts/set-admin-password.ts <管理员邮箱>");
  if (password.length < 8) throw new Error("口令至少 8 位");
  if (new TextEncoder().encode(password).length > 72) throw new Error("口令过长，bcrypt 在 72 字节处截断");
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error(`账号不存在：${email}`);
  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.update({ where: { email }, data: { passwordHash, role: "admin", status: "active" } });
  const verified = await bcrypt.compare(password, passwordHash);
  console.log(`OK ${email} role=admin status=active hashVerified=${verified}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
