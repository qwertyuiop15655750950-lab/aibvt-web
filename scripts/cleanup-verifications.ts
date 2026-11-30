// 实名 7 天脱敏 + 删图 清理脚本（合规定时任务）。
// 运行：cd app && npx tsx scripts/cleanup-verifications.ts
// 建议由 systemd timer / cron 每日跑一次；脚本幂等，重复执行无副作用。
import { cleanupExpiredVerifications } from "../src/lib/verification-cleanup";

async function main() {
  const r = await cleanupExpiredVerifications();
  // eslint-disable-next-line no-console
  console.log(`实名 7 天脱敏清理完成：扫描 ${r.scanned}，脱敏 ${r.masked}，失败 ${r.failed}`);
  if (r.failed > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
