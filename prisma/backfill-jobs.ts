// 一次性生产回填（2026-11-17）：给 6 个现有岗位补 地点/类型/经验/时薪/月薪（用户定方案 A）。
// 用法：DATABASE_URL=<生产库> npx tsx prisma/backfill-jobs.ts —— 按标题匹配，可重复执行。
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const DATA: Record<
  string,
  { location: string; jobType: string; experience: string; hourlyPay: number; monthlyPay: number }
> = {
  课程助教岗: {
    location: "江苏 · 无锡",
    jobType: "兼职",
    experience: "经验不限",
    hourlyPay: 30,
    monthlyPay: 2600,
  },
  直播运营岗: {
    location: "江苏 · 无锡",
    jobType: "兼职",
    experience: "有经验优先",
    hourlyPay: 35,
    monthlyPay: 3000,
  },
  活动执行岗: {
    location: "江苏 · 无锡",
    jobType: "兼职",
    experience: "经验不限",
    hourlyPay: 28,
    monthlyPay: 2400,
  },
  短视频剪辑岗: {
    location: "江苏 · 无锡",
    jobType: "兼职",
    experience: "有经验优先",
    hourlyPay: 32,
    monthlyPay: 2800,
  },
  校园大使岗: {
    location: "江苏 · 无锡",
    jobType: "兼职",
    experience: "经验不限",
    hourlyPay: 25,
    monthlyPay: 2000,
  },
  内容运营岗: {
    location: "江苏 · 无锡",
    jobType: "实习",
    experience: "经验不限",
    hourlyPay: 30,
    monthlyPay: 2600,
  },
};

async function main() {
  for (const [title, data] of Object.entries(DATA)) {
    const r = await db.job.updateMany({ where: { title }, data });
    console.log(title, "updated:", r.count);
  }
}

main().finally(() => db.$disconnect());
