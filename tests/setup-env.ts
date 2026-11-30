// 保留本地测试可用的其他配置；数据库必须由调用者显式指定。
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const envPath = path.resolve(__dirname, "../.env");
if (!process.env.DATABASE_URL && existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
    if (m && m[1] !== "DATABASE_URL" && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
